#!/usr/bin/env python3
"""Build the pure static pages of 皐月ノPROJECT from data/*.js.

Only the Python standard library is used. The generated HTML, CSS and JS are
still plain static files that also work when index.html is opened directly.
"""

from __future__ import annotations

import argparse
import html
import json
import posixpath
import re
import shutil
import sys
from pathlib import Path
from typing import Any, Callable, Dict, Iterable, List, Optional, Tuple
from urllib.parse import urlparse

import md_lite


ROOT = Path(__file__).resolve().parent.parent
PUNCH_SRC = ROOT / "games-src" / "punch"
GUN_SRC = ROOT / "games-src" / "gun"
TOOLS_SRC = ROOT / "tools-src" / "linear-system-solver"
MANIFEST_NAME = ".build-manifest.json"
SLUG_RE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
YEAR_RE = re.compile(r"^\d{4}$")
GLOBAL_RE = re.compile(r"^[A-Z][A-Z0-9_]*$")
STATUS_CLASS = {
    "已完成": "completed",
    "进行中": "progress",
    "转载": "reposted",
}
PALETTES = ("amber", "sky", "pine")
GENERATED_NOTICE = "<!-- 此文件由 tools/build.py 从 data/*.js 生成；请修改数据文件，不要直接编辑本页。 -->"


class BuildError(Exception):
    """A problem with source data or build configuration."""


def need(condition: bool, message: str) -> None:
    if not condition:
        raise BuildError(message)


def is_text(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def need_text(obj: Dict[str, Any], key: str, where: str) -> str:
    value = obj.get(key)
    need(is_text(value), f"{where}: “{key}” 必须是非空字符串")
    return value.strip()


def need_text_list(obj: Dict[str, Any], key: str, where: str, allow_empty: bool = False) -> List[str]:
    value = obj.get(key)
    need(isinstance(value, list), f"{where}: “{key}” 必须是字符串数组")
    if not allow_empty:
        need(bool(value), f"{where}: “{key}” 不能为空数组")
    for index, item in enumerate(value):
        need(is_text(item), f"{where}: “{key}[{index}]” 必须是非空字符串")
    return value


def read_assignment(path: Path, global_name: str) -> Dict[str, Any]:
    """Read `window.GLOBAL = { ... };` while keeping the file a classic JS file."""
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError as exc:
        raise BuildError(f"无法读取数据文件 {path}: {exc}") from exc
    # Match the real assignment at the start of a line, not the example that
    # appears inside the leading documentation comment.
    marker = re.search(rf"^[ \t]*window\.{re.escape(global_name)}\s*=\s*", text, re.MULTILINE)
    need(marker is not None, f"{path.name}: 找不到 window.{global_name} = ... 数据声明")
    start = marker.end()
    end = text.rfind(";")
    need(end > start, f"{path.name}: 数据声明末尾缺少分号")
    payload = text[start:end].strip()
    try:
        data = json.loads(payload)
    except json.JSONDecodeError as exc:
        raise BuildError(
            f"{path.name}: JSON 数据格式有误（第 {exc.lineno} 行第 {exc.colno} 列）：{exc.msg}"
        ) from exc
    need(isinstance(data, dict), f"{path.name}: 顶层必须是对象")
    return data


def validate_anchor_list(value: Any, where: str, valid_ids: Iterable[str]) -> List[Dict[str, str]]:
    need(isinstance(value, list) and value, f"{where} 必须是非空数组")
    valid = set(valid_ids)
    result: List[Dict[str, str]] = []
    for index, item in enumerate(value):
        loc = f"{where}[{index}]"
        need(isinstance(item, dict), f"{loc} 必须是对象")
        label = need_text(item, "label", loc)
        href = need_text(item, "href", loc)
        need(href.startswith("#") and href[1:] in valid, f"{loc}: 锚点 {href!r} 没有对应的页面 id")
        result.append({"label": label, "href": href})
    return result


def validate_site(site: Dict[str, Any]) -> Dict[str, Any]:
    for key in ("siteName", "tagline", "basePath", "repoUrl", "pagesUrl", "defaultRoute"):
        need_text(site, key, "data/site.js")
    need(site["siteName"] == "皐月ノPROJECT", "data/site.js: 网站名固定为 皐月ノPROJECT")
    need(site["basePath"].startswith("/") and not site["basePath"].endswith("/"), "data/site.js: basePath 应以 / 开头且不以 / 结尾")
    need_text(site, "githubUser", "data/site.js")
    need_text(site, "repoName", "data/site.js")
    need(isinstance(site.get("copyrightYear"), int), "data/site.js: copyrightYear 必须是整数")
    nav = site.get("nav")
    need(isinstance(nav, list) and nav, "data/site.js: nav 必须是非空数组")
    seen_slugs = set()
    intro_count = 0
    for index, item in enumerate(nav):
        where = f"data/site.js nav[{index}]"
        need(isinstance(item, dict), f"{where} 必须是对象")
        slug = need_text(item, "slug", where)
        need(SLUG_RE.fullmatch(slug) is not None, f"{where}: slug {slug!r} 只能使用小写英文、数字和连字符")
        need(slug not in seen_slugs, f"{where}: slug {slug!r} 重复")
        seen_slugs.add(slug)
        need_text(item, "label", where)
        need_text(item, "description", where)
        need_text(item, "code", where)
        need_text(item, "icon", where)
        need_text(item, "dataFile", where)
        data_global = need_text(item, "dataGlobal", where)
        need(GLOBAL_RE.fullmatch(data_global) is not None, f"{where}: dataGlobal 需为全大写标识符")
        kind = item.get("type")
        need(kind in ("intro", "cards"), f"{where}: type 只能是 intro 或 cards")
        data_file = Path(item["dataFile"])
        need(not data_file.is_absolute() and ".." not in data_file.parts, f"{where}: dataFile 必须是仓库内的相对路径")
        need((ROOT / data_file).is_file(), f"{where}: 找不到数据文件 {item['dataFile']}")
        if kind == "intro":
            intro_count += 1
        else:
            need(item.get("palette") in PALETTES, f"{where}: palette 只能是 {' / '.join(PALETTES)}")
    need(intro_count == 1, "data/site.js: 必须有且只有一个 type=intro 的栏目")
    need(site["defaultRoute"] in seen_slugs, "data/site.js: defaultRoute 必须是已登记的栏目 slug")
    default_nav = next(item for item in nav if item["slug"] == site["defaultRoute"])
    need(default_nav["type"] == "intro", "data/site.js: defaultRoute 应指向 intro 栏目")
    return site


def validate_intro(data: Dict[str, Any], site: Dict[str, Any]) -> Dict[str, Any]:
    where = "data/intro.js"
    for key in ("eyebrow", "title", "welcome", "leadTitle", "lead", "sidebarTitle"):
        need_text(data, key, where)
    need(site["siteName"] in data["welcome"], f"{where}: welcome 文案应包含固定的网站名")
    need_text_list(data, "chips", where)
    sections = data.get("sections")
    need(isinstance(sections, list) and sections, f"{where}: sections 必须是非空数组")
    ids = {"welcome"}
    for index, section in enumerate(sections):
        loc = f"{where} sections[{index}]"
        need(isinstance(section, dict), f"{loc} 必须是对象")
        section_id = need_text(section, "id", loc)
        need(SLUG_RE.fullmatch(section_id) is not None, f"{loc}: id 仅可使用小写英文、数字和连字符")
        need(section_id not in ids, f"{loc}: id {section_id!r} 重复")
        ids.add(section_id)
        need_text(section, "kicker", loc)
        need_text(section, "heading", loc)
        need_text_list(section, "paragraphs", loc, allow_empty=True)
        kind = section.get("kind")
        need(kind in (None, "directory"), f"{loc}: kind 目前仅支持 directory")
        if kind == "directory":
            need(section_id == "start", f"{loc}: directory 区块的 id 应为 start")
        if "points" in section:
            need(isinstance(section["points"], list) and section["points"], f"{loc}: points 必须是非空数组")
            for point_index, point in enumerate(section["points"]):
                need(isinstance(point, dict), f"{loc}: points[{point_index}] 必须是对象")
                need_text(point, "title", f"{loc} points[{point_index}]")
                need_text(point, "text", f"{loc} points[{point_index}]")
        if "steps" in section:
            need(isinstance(section["steps"], list) and section["steps"], f"{loc}: steps 必须是非空数组")
            for step_index, step in enumerate(section["steps"]):
                need(isinstance(step, dict), f"{loc}: steps[{step_index}] 必须是对象")
                need_text(step, "title", f"{loc} steps[{step_index}]")
                need_text(step, "text", f"{loc} steps[{step_index}]")
        if "faqs" in section:
            need(isinstance(section["faqs"], list) and section["faqs"], f"{loc}: faqs 必须是非空数组")
            for faq_index, faq in enumerate(section["faqs"]):
                need(isinstance(faq, dict), f"{loc}: faqs[{faq_index}] 必须是对象")
                need_text(faq, "q", f"{loc} faqs[{faq_index}]")
                need_text(faq, "a", f"{loc} faqs[{faq_index}]")
    data["sidebar"] = validate_anchor_list(data.get("sidebar"), f"{where} sidebar", ids)
    data["toc"] = validate_anchor_list(data.get("toc"), f"{where} toc", ids)
    return data


def validate_category(nav: Dict[str, Any], data: Dict[str, Any]) -> Dict[str, Any]:
    where = f"{nav['dataFile']}"
    for key in ("eyebrow", "headline", "intro", "note"):
        need_text(data, key, where)
    cards = data.get("cards")
    need(isinstance(cards, list), f"{where}: cards 必须是数组")
    seen = set()
    for index, card in enumerate(cards):
        loc = f"{where} cards[{index}]"
        need(isinstance(card, dict), f"{loc} 必须是对象")
        slug = need_text(card, "slug", loc)
        need(SLUG_RE.fullmatch(slug) is not None, f"{loc}: slug {slug!r} 只能使用小写英文、数字和连字符")
        need(slug not in seen, f"{loc}: slug {slug!r} 重复")
        seen.add(slug)
        need_text(card, "title", loc)
        need_text(card, "summary", loc)
        status = need_text(card, "status", loc)
        need(status in STATUS_CLASS, f"{loc}: status 只能是 已完成 / 进行中 / 转载")
        year = need_text(card, "year", loc)
        need(YEAR_RE.fullmatch(year) is not None, f"{loc}: year 必须是四位年份字符串")
        need_text_list(card, "tags", loc)
        need_text_list(card, "body", loc)
        need_text_list(card, "notes", loc)
        if "notesTitle" in card:
            need_text(card, "notesTitle", loc)
        else:
            card["notesTitle"] = "看点速记"
        if "entryNote" in card:
            need_text(card, "entryNote", loc)
        else:
            card["entryNote"] = "项目入口的说明尚未补充。"
        external = card.get("externalUrl", "")
        need(isinstance(external, str), f"{loc}: externalUrl 必须是字符串")
        if external.strip():
            parsed = urlparse(external.strip())
            need(parsed.scheme in ("http", "https") and bool(parsed.netloc), f"{loc}: externalUrl 必须是 http(s) 链接或留空")
            card["externalUrl"] = external.strip()
        else:
            card["externalUrl"] = ""
        palette = card.get("palette", nav["palette"])
        need(palette in PALETTES, f"{loc}: palette 只能是 {' / '.join(PALETTES)}")
        card["palette"] = palette
        if "gameId" in card:
            need(is_text(card["gameId"]), f"{loc}: gameId 必须是非空字符串")
            need(card["gameId"] in ("punch", "gun"), f"{loc}: gameId 只支持 punch 或 gun")
        if "toolId" in card:
            need(is_text(card["toolId"]), f"{loc}: toolId 必须是非空字符串")
            need(card["toolId"] in ("linear-system-solver",), f"{loc}: 目前 toolId 只支持 linear-system-solver")
        need(not (card.get("gameId") and card.get("toolId")), f"{loc}: gameId 与 toolId 不能同时填写")
    return data


def load_content() -> Tuple[Dict[str, Any], Dict[str, Any], List[Dict[str, Any]]]:
    site = validate_site(read_assignment(ROOT / "data" / "site.js", "SATSUKI_SITE"))
    intro: Optional[Dict[str, Any]] = None
    categories: List[Dict[str, Any]] = []
    for nav in site["nav"]:
        raw = read_assignment(ROOT / nav["dataFile"], nav["dataGlobal"])
        if nav["type"] == "intro":
            intro = validate_intro(raw, site)
        else:
            categories.append({"nav": nav, "data": validate_category(nav, raw)})
    need(intro is not None, "缺少 intro 数据")
    return site, intro, categories


def esc(value: Any) -> str:
    return html.escape(str(value), quote=True)


def short_description(text: str, limit: int = 156) -> str:
    compact = re.sub(r"\s+", " ", text).strip()
    return compact if len(compact) <= limit else compact[: limit - 1] + "…"


def relative_url(current_route: str, target_route: str) -> str:
    start = "/" + current_route if current_route else "/"
    destination = "/" + target_route if target_route else "/"
    relative = posixpath.relpath(destination, start)
    return "./" if relative == "." else relative + "/"


def absolute_url(site: Dict[str, Any], target_route: str) -> str:
    base = site["basePath"].rstrip("/")
    if not target_route:
        return base + "/"
    return f"{base}/{target_route}/"


def asset_prefix(route: str) -> str:
    depth = len([part for part in route.split("/") if part])
    return "../" * depth


ICONS: Dict[str, str] = {
    "book": '<path d="M4 5.5c2.8-.8 5.4-.3 8 1.7v12c-2.6-2-5.2-2.5-8-1.7z"/><path d="M20 5.5c-2.8-.8-5.4-.3-8 1.7v12c2.6-2 5.2-2.5 8-1.7z"/>',
    "gamepad": '<path d="M8.2 8.5h7.6a5 5 0 0 1 4.8 3.7l1 4.1a3 3 0 0 1-5.3 2.7l-1.4-2H9.1l-1.4 2a3 3 0 0 1-5.3-2.7l1-4.1a5 5 0 0 1 4.8-3.7Z"/><path d="M7.5 11v4M5.5 13h4"/><circle cx="15.8" cy="12.2" r=".9" fill="currentColor" stroke="none"/><circle cx="18.2" cy="14" r=".9" fill="currentColor" stroke="none"/>',
    "cube": '<path d="m12 2.8 8 4.4v9.6l-8 4.4-8-4.4V7.2z"/><path d="m4.3 7.3 7.7 4.3 7.7-4.3M12 11.6v9.2"/>',
    "folder": '<path d="M3 7.5a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    "menu": '<path d="M4 7h16M4 12h16M4 17h16"/>',
    "sun": '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    "moon": '<path d="M20.4 14.2A8.8 8.8 0 0 1 9.8 3.6 8.8 8.8 0 1 0 20.4 14.2Z"/>',
    "github": '<path d="M12 2.7a9.3 9.3 0 0 0-2.9 18.1c.5.1.6-.2.6-.5v-1.8c-2.6.6-3.1-1.1-3.1-1.1-.4-1.1-1-1.3-1-1.3-.9-.6.1-.6.1-.6.9.1 1.4 1 1.4 1 .8 1.4 2.2 1 2.7.8.1-.6.3-1 .6-1.3-2.1-.2-4.3-1-4.3-4.7 0-1 .4-1.9 1-2.5-.1-.2-.4-1.2.1-2.5 0 0 .8-.3 2.6 1a9 9 0 0 1 4.7 0c1.8-1.3 2.6-1 2.6-1 .5 1.3.2 2.3.1 2.5.6.6 1 1.5 1 2.5 0 3.6-2.2 4.4-4.3 4.7.3.3.6.9.6 1.8v2.7c0 .3.2.6.6.5A9.3 9.3 0 0 0 12 2.7Z" fill="currentColor" stroke="none"/>',
    "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    "arrow-left": '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    "arrow-up-right": '<path d="M7 17 17 7M8 7h9v9"/>',
    "arrow-up": '<path d="M12 19V5M6 11l6-6 6 6"/>',
    "calendar": '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
    "spark": '<path d="M12 2.8c.6 5.2 2.7 7.3 7.9 7.9-5.2.6-7.3 2.7-7.9 7.9-.6-5.2-2.7-7.3-7.9-7.9 5.2-.6 7.3-2.7 7.9-7.9Z"/>',
    "compass": '<circle cx="12" cy="12" r="9"/><path d="m15.7 8.3-2.1 5.3-5.3 2.1 2.1-5.3z"/>',
    "chevron-down": '<path d="m6 9 6 6 6-6"/>',
    "play": '<path d="M8 5.2v13.6L19 12 8 5.2Z" fill="currentColor" stroke="none"/>',
}

BRAND_MARK = (
    '<span class="brand__mark" aria-hidden="true">'
    '<svg viewBox="0 0 40 40" focusable="false">'
    '<rect width="40" height="40" rx="12" fill="currentColor"/>'
    '<circle cx="28.3" cy="12" r="3.4" fill="#f6c66b"/>'
    '<path d="M6.5 29.5 17.5 10l6.5 10.6 3-4.6 7 13.5H6.5Z" fill="#fff" fill-opacity=".96"/>'
    '<path d="M12 31.5c5.4-2.2 11-2.2 16 0" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-opacity=".72"/>'
    "</svg></span>"
)


def icon(name: str, class_name: str = "") -> str:
    inner = ICONS.get(name, ICONS["folder"])
    classes = "icon" + (f" {class_name}" if class_name else "")
    return (
        f'<svg class="{classes}" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
        f'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" '
        f'aria-hidden="true" focusable="false">{inner}</svg>'
    )


def status_badge(status: str) -> str:
    status_class = STATUS_CLASS[status]
    return (
        f'<span class="status-badge status-badge--{status_class}">'
        f'<span class="status-badge__dot" aria-hidden="true"></span>{esc(status)}</span>'
    )


def tag_list(tags: Iterable[str]) -> str:
    items = "".join(f"<li>{esc(tag)}</li>" for tag in tags)
    return f'<ul class="tag-list" aria-label="标签">{items}</ul>'


def breadcrumbs(trail: List[Tuple[str, Optional[str]]], url_for: Callable[[str], str]) -> str:
    parts: List[str] = []
    for index, (label, route) in enumerate(trail):
        if route is None:
            parts.append(f'<span class="breadcrumbs__current" aria-current="page">{esc(label)}</span>')
        else:
            parts.append(f'<a href="{esc(url_for(route))}">{esc(label)}</a>')
        if index < len(trail) - 1:
            parts.append('<span class="breadcrumbs__sep" aria-hidden="true">/</span>')
    return f'<nav class="breadcrumbs" aria-label="面包屑">{"".join(parts)}</nav>'


def layout(
    *,
    site: Dict[str, Any],
    title: str,
    description: str,
    body: str,
    active_slug: Optional[str],
    asset_url: Callable[[str], str],
    url_for: Callable[[str], str],
    body_class: str,
    extra_head: str = "",
) -> str:
    full_title = f"{title}｜{site['siteName']}" if title else site["siteName"]
    meta_description = short_description(description)
    extra_head_html = ("\n" + extra_head.strip()) if extra_head.strip() else ""

    nav_links: List[str] = []
    menu_links: List[str] = []
    for item in site["nav"]:
        is_active = item["slug"] == active_slug
        nav_class = "nav-link is-active" if is_active else "nav-link"
        current = ' aria-current="page"' if is_active else ""
        href = url_for(item["slug"])
        nav_links.append(
            f'<a class="{nav_class}" href="{esc(href)}"{current}>'
            f'{icon(item["icon"])}<span>{esc(item["label"])}</span></a>'
        )
        menu_class = "menu-link is-active" if is_active else "menu-link"
        menu_links.append(
            f'<li><a class="{menu_class}" href="{esc(href)}"{current}>'
            f'<span class="menu-link__icon">{icon(item["icon"])}</span>'
            f'<span class="menu-link__copy"><strong>{esc(item["label"])}</strong><small>{esc(item["description"])}</small></span>'
            f'{icon("arrow-right", "menu-link__arrow")}</a></li>'
        )

    header = f"""
<div class="masthead" id="top">
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="{esc(url_for(''))}" aria-label="{esc(site['siteName'])} 首页">
        {BRAND_MARK}
        <span class="brand__text">
          <span class="brand__name">{esc(site['siteName'])}</span>
          <span class="brand__sub" aria-hidden="true">PROJECT ATLAS / {esc(site['copyrightYear'])}</span>
        </span>
      </a>
      <div class="header-actions" role="group" aria-label="站点工具">
        <button class="icon-button menu-toggle" type="button" aria-expanded="false" aria-controls="site-menu" aria-haspopup="true" title="打开站内菜单">
          {icon('menu')}<span class="button-label">菜单</span>
        </button>
        <button class="icon-button theme-toggle" type="button" aria-label="切换为深色模式" title="切换为深色模式">
          {icon('moon', 'theme-icon theme-icon--moon')}
          {icon('sun', 'theme-icon theme-icon--sun')}
        </button>
        <a class="icon-button github-link" href="{esc(site['repoUrl'])}" target="_blank" rel="noopener noreferrer" aria-label="打开 GitHub 仓库（新标签页）" title="GitHub 仓库">
          {icon('github')}<span class="button-label github-link__label">GitHub</span>
        </a>
      </div>
      <div class="menu-panel" id="site-menu" hidden>
        <div class="menu-panel__head">
          <p class="menu-panel__eyebrow">SITE INDEX</p>
          <p class="menu-panel__title">站内索引</p>
        </div>
        <nav aria-label="站内菜单"><ul class="menu-list">{''.join(menu_links)}</ul></nav>
        <p class="menu-panel__foot">沿着栏目慢慢走，每一张卡片都能单独打开。</p>
      </div>
    </div>
  </header>
  <nav class="primary-nav" aria-label="顶栏栏目">
    <div class="container nav-inner">
      {''.join(nav_links)}
      <span class="nav-caption" aria-hidden="true">慢慢看，常回来。</span>
    </div>
  </nav>
</div>
"""
    footer = f"""
<footer class="site-footer">
  <div class="container footer-inner">
    <div class="footer-brand-block">
      <a class="footer-brand" href="{esc(url_for(''))}">
        <span class="footer-brand__mark" aria-hidden="true">{BRAND_MARK}</span>
        <span>{esc(site['siteName'])}</span>
      </a>
      <p>{esc(site['tagline'])}</p>
    </div>
    <div class="footer-meta">
      <a class="footer-top" href="#top">回到顶部 {icon('arrow-up')}</a>
      <p>© {esc(site['copyrightYear'])} {esc(site['siteName'])} <span aria-hidden="true">·</span> 慢慢搭，常更新。</p>
    </div>
  </div>
</footer>
"""
    return f"""<!doctype html>
{GENERATED_NOTICE}
<html lang="zh-CN" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="theme-color" content="#f6f8fc">
  <meta name="description" content="{esc(meta_description)}">
  <title>{esc(full_title)}</title>
  <link rel="icon" type="image/svg+xml" href="{esc(asset_url('assets/favicon.svg'))}">
  <script>
    (function () {{
      try {{
        var saved = localStorage.getItem('satsuki-theme');
        if (saved === 'dark' || saved === 'light') document.documentElement.dataset.theme = saved;
      }} catch (error) {{}}
    }})();
  </script>
  <link rel="stylesheet" href="{esc(asset_url('assets/css/style.css'))}">
  <script src="{esc(asset_url('assets/js/site.js'))}" defer></script>{extra_head_html}
</head>
<body class="{esc(body_class)}">
  <a class="skip-link" href="#main-content">跳到主要内容</a>
  {header.strip()}
  {body.strip()}
  {footer.strip()}
</body>
</html>
"""


def anchor_links(items: List[Dict[str, str]], class_name: str, first_active: bool = False) -> str:
    result: List[str] = []
    for index, item in enumerate(items, start=1):
        classes = class_name + (" is-active" if first_active and index == 1 else "")
        result.append(
            f'<li><a class="{classes}" data-spy-link href="{esc(item["href"])}">'
            f'<span class="link-number" aria-hidden="true">{index:02d}</span>'
            f'<span>{esc(item["label"])}</span></a></li>'
        )
    return "".join(result)


def render_directory_cards(categories: List[Dict[str, Any]], url_for: Callable[[str], str]) -> str:
    cards: List[str] = []
    for category in categories:
        nav = category["nav"]
        cards.append(
            f'<a class="directory-card palette-{esc(nav["palette"])}" href="{esc(url_for(nav["slug"]))}">'
            f'<div class="directory-card__top"><span class="directory-card__icon">{icon(nav["icon"])}</span>'
            f'<span class="directory-card__count">{len(category["data"]["cards"]):02d} 个条目</span></div>'
            f'<p class="directory-card__code">{esc(nav["code"])} / {esc(nav["slug"])}</p>'
            f'<h3>{esc(nav["label"])}</h3>'
            f'<p class="directory-card__desc">{esc(nav["description"])}</p>'
            f'<span class="directory-card__cta">进入栏目 {icon("arrow-right")}</span></a>'
        )
    return f'<div class="directory-grid">{"".join(cards)}</div>'


def render_intro_sections(intro: Dict[str, Any], categories: List[Dict[str, Any]], url_for: Callable[[str], str]) -> str:
    chunks: List[str] = []
    for section in intro["sections"]:
        section_id = section["id"]
        rows: List[str] = [
            f'<section class="intro-section" id="{esc(section_id)}">',
            f'<p class="section-kicker">{esc(section["kicker"])}</p>',
            f'<h2>{esc(section["heading"])}</h2>',
        ]
        for paragraph in section.get("paragraphs", []):
            rows.append(f"<p>{esc(paragraph)}</p>")
        if section.get("points"):
            rows.append('<div class="principle-grid">')
            for index, point in enumerate(section["points"], start=1):
                rows.append(
                    f'<article class="principle-card"><span class="principle-card__num" aria-hidden="true">{index:02d}</span>'
                    f'<h3>{esc(point["title"])}</h3><p>{esc(point["text"])}</p></article>'
                )
            rows.append("</div>")
        if section.get("kind") == "directory":
            rows.append(render_directory_cards(categories, url_for))
        if section.get("steps"):
            rows.append('<ol class="step-list">')
            for index, step in enumerate(section["steps"], start=1):
                rows.append(
                    f'<li class="step-item"><span class="step-item__num" aria-hidden="true">{index:02d}</span>'
                    f'<div><h3>{esc(step["title"])}</h3><p>{esc(step["text"])}</p></div></li>'
                )
            rows.append("</ol>")
        if section.get("faqs"):
            rows.append('<div class="faq-list">')
            for faq in section["faqs"]:
                rows.append(
                    f'<details class="faq-item"><summary><span>{esc(faq["q"])}</span>'
                    f'<span class="faq-item__icon" aria-hidden="true"></span></summary>'
                    f'<div class="faq-item__answer"><p>{esc(faq["a"])}</p></div></details>'
                )
            rows.append("</div>")
        rows.append("</section>")
        chunks.append("\n".join(rows))
    return "\n".join(chunks)


def render_intro_page(
    site: Dict[str, Any],
    intro: Dict[str, Any],
    categories: List[Dict[str, Any]],
    route: str,
    url_for: Callable[[str], str],
) -> str:
    intro_nav = next(item for item in site["nav"] if item["type"] == "intro")
    total_cards = sum(len(category["data"]["cards"]) for category in categories)
    toc_links = anchor_links(intro["toc"], "toc-link", first_active=True)
    side_links = anchor_links(intro["sidebar"], "side-link", first_active=True)

    side_directory = "".join(
        f'<li><a class="side-directory-link" href="{esc(url_for(category["nav"]["slug"]))}">'
        f'<span>{esc(category["nav"]["label"])}</span>{icon("arrow-right")}</a></li>'
        for category in categories
    )
    hero_chips = "".join(f'<li>{esc(chip)}</li>' for chip in intro["chips"])
    welcome = esc(intro["welcome"]).replace(
        esc(site["siteName"]), f'<span class="accent-text">{esc(site["siteName"])}</span>', 1
    )

    body = f"""
<main id="main-content" class="site-main page-stage">
  <div class="container docs-shell">
    <aside class="docs-sidebar docs-sidebar--left panel" aria-label="项目介绍侧栏">
      <p class="side-eyebrow">PROJECT INTRO</p>
      <h2 class="side-title">{esc(intro["sidebarTitle"])}</h2>
      <nav aria-label="本页主题"><ul class="side-nav">{side_links}</ul></nav>
      <div class="side-card">
        <p class="side-card__label">站内导览</p>
        <p class="side-card__lead">{len(site["nav"]):02d} 个栏目，一张慢慢展开的地图。</p>
        <ul class="side-directory">{side_directory}</ul>
      </div>
    </aside>

    <article class="docs-content panel">
      <details class="mobile-toc">
        <summary><span>{icon('compass')} 本页目录</span><span class="mobile-toc__hint">点击展开</span></summary>
        <nav aria-label="移动端本页目录"><ul class="toc-nav">{toc_links}</ul></nav>
      </details>

      <header class="intro-hero" id="welcome">
        {breadcrumbs([('首页', ''), (intro['title'], None)], url_for)}
        <div class="hero-kicker">
          <span class="eyebrow">{esc(intro["eyebrow"])}</span>
          <span class="hero-kicker__rule" aria-hidden="true"></span>
          <span class="hero-kicker__edition">初版 · {esc(site["copyrightYear"])}</span>
        </div>
        <div class="hero-title-row">
          <h1>{esc(intro["title"])}</h1>
          <span class="hero-watermark" aria-hidden="true">皐</span>
        </div>
        <div class="hero-welcome">
          {icon('spark', 'hero-welcome__mark')}
          <h2>{welcome}</h2>
        </div>
        <div class="lead-quote">
          <p class="lead-quote__title">{esc(intro["leadTitle"])}</p>
          <p class="lead-quote__text">{esc(intro["lead"])}</p>
        </div>
        <ul class="hero-chips" aria-label="站点速览">{hero_chips}</ul>
      </header>

      <div class="doc-divider" role="presentation"></div>
      {render_intro_sections(intro, categories, url_for)}
      <footer class="intro-signoff">
        <span class="intro-signoff__rule" aria-hidden="true"></span>
        <span>{esc(site["siteName"])} · {esc(intro["title"])}</span>
        <span class="intro-signoff__rule" aria-hidden="true"></span>
      </footer>
    </article>

    <aside class="docs-sidebar docs-sidebar--right" aria-label="页面目录与站点速览">
      <div class="toc-card panel">
        <p class="toc-eyebrow">ON THIS PAGE</p>
        <h2 class="toc-title">本页目录</h2>
        <nav aria-label="本页目录"><ul class="toc-nav">{toc_links}</ul></nav>
      </div>
      <div class="atlas-card">
        <span class="atlas-card__num" aria-hidden="true">{len(site["nav"]):02d}</span>
        <p class="atlas-card__label">个栏目，慢慢逛</p>
        <p class="atlas-card__stats">{total_cards} 张卡片已经就位</p>
        <a class="atlas-card__link" href="#start">打开站内地图 {icon('arrow-right')}</a>
      </div>
    </aside>
  </div>
</main>
"""
    return layout(
        site=site,
        title=intro["title"],
        description=intro["lead"],
        body=body,
        active_slug=intro_nav["slug"],
        asset_url=lambda path: asset_prefix(route) + path,
        url_for=url_for,
        body_class="page-docs",
    )


def game_tabs(
    handbook_href: str,
    play_href: str,
    active: str,
    game_name: str = "打拳",
    handbook_label: str = "玩家手册",
) -> str:
    def tab(key: str, label: str, href: str, icon_name: str) -> str:
        classes = "punch-tab is-active" if key == active else "punch-tab"
        current = ' aria-current="page"' if key == active else ""
        return f'<a class="{classes}" href="{esc(href)}"{current}>{icon(icon_name)}<span>{esc(label)}</span></a>'

    return (
        f'<nav class="punch-tabs" aria-label="《{esc(game_name)}》页面切换">'
        + tab("handbook", handbook_label, handbook_href, "book")
        + tab("play", "人机对战", play_href, "play")
        + "</nav>"
    )


def render_punch_rulebook() -> str:
    """Embed the complete player manual rendered from the source Markdown."""
    manual_text = (PUNCH_SRC / "manual.md").read_text(encoding="utf-8-sig")
    result = md_lite.render_manual(manual_text, heading_offset=1)
    toc = "".join(
        f'<li><a href="#{esc(item["id"])}">{esc(item["label"])}</a></li>' for item in result.toc
    )
    return f"""
<section class="punch-manual" id="manual" aria-label="《打拳》玩家手册全文">
  <div class="punch-manual__banner">
    <p class="eyebrow">PLAYER HANDBOOK / 玩家手册</p>
    <p>《打拳》玩家手册全文。窄屏下，规则表格可在框内左右滑动查看。</p>
  </div>
  <nav class="punch-manual-toc" aria-label="玩家手册目录">
    <p class="punch-manual-toc__label">手册目录</p>
    <ol>{toc}</ol>
  </nav>
  <div class="punch-manual__content">
    {result.html}
  </div>
</section>
"""


def render_gun_rulebook() -> str:
    """Render the complete 打枪 handbook, with each chapter as a native details block."""
    manual_text = (GUN_SRC / "manual.md").read_text(encoding="utf-8-sig")
    result = md_lite.render_manual(manual_text, heading_offset=1)
    parts = re.split(
        r'(?=<h3 id="manual-section-\d+" class="md-heading md-h2">)',
        result.html,
    )
    sections = []
    for part in parts[1:]:
        match = re.match(
            r'<h3 id="(manual-section-\d+)" class="md-heading md-h2">(.*?)</h3>\s*',
            part,
            flags=re.S,
        )
        if not match:
            continue
        section_id, label = match.group(1), match.group(2)
        body = part[match.end():]
        sections.append(
            f'<details class="gun-rule-section" id="{esc(section_id)}" open>'
            f'<summary><span>{label}</span><span class="gun-rule-section__toggle" aria-hidden="true"></span></summary>'
            f'<div class="gun-rule-section__body">{body}</div>'
            '</details>'
        )
    toc = "".join(
        f'<li><a href="#{esc(item["id"])}">{esc(item["label"])}</a></li>'
        for item in result.toc
    )
    return f"""
<section class="punch-manual gun-manual" id="manual" aria-label="《打枪》游戏介绍与玩家手册全文">
  <div class="punch-manual__banner">
    <p class="eyebrow">PLAYER HANDBOOK / 游戏介绍</p>
    <p>《打枪》完整玩家手册。每个章节都可以点击标题展开或收起；窄屏下，规则表格可在框内左右滑动查看。</p>
  </div>
  <nav class="punch-manual-toc" aria-label="《打枪》游戏介绍目录">
    <p class="punch-manual-toc__label">手册目录</p>
    <ol>{toc}</ol>
  </nav>
  <div class="punch-manual__content gun-manual__content">
    <h2 class="punch-manual__title" id="gun-manual-title">《打枪》玩家手册</h2>
    {''.join(sections)}
  </div>
</section>
"""


def render_punch_play_page(
    site: Dict[str, Any],
    category: Dict[str, Any],
    card: Dict[str, Any],
    route: str,
    url_for: Callable[[str], str],
) -> str:
    nav = category["nav"]
    category_route = nav["slug"]
    detail_route = f"{category_route}/{card['slug']}"
    template = (PUNCH_SRC / "play-body.html").read_text(encoding="utf-8-sig")
    body = template.replace(
        "{{BREADCRUMBS}}",
        breadcrumbs([("首页", ""), (nav["label"], category_route), (card["title"], detail_route), ("人机对战", None)], url_for),
    ).replace(
        "{{GAME_TABS}}",
        game_tabs(url_for(detail_route), url_for(route), "play"),
    )

    def asset(path: str) -> str:
        return asset_prefix(route) + path

    extra_head = "\n".join(
        [
            f'<link rel="stylesheet" href="{esc(asset("assets/games/punch/punch.css"))}">',
            f'<script src="{esc(asset("assets/games/punch/rules.js"))}" defer></script>',
            f'<script src="{esc(asset("assets/games/punch/ai.js"))}" defer></script>',
            f'<script src="{esc(asset("assets/games/punch/controller.js"))}" defer></script>',
            f'<script src="{esc(asset("assets/games/punch/ui.js"))}" defer></script>',
        ]
    )
    return layout(
        site=site,
        title=f"{card['title']} · 人机对战",
        description=card["summary"],
        body=body,
        active_slug=nav["slug"],
        asset_url=asset,
        url_for=url_for,
        body_class="page-punch-play",
        extra_head=extra_head,
    )


def render_gun_play_page(
    site: Dict[str, Any],
    category: Dict[str, Any],
    card: Dict[str, Any],
    route: str,
    url_for: Callable[[str], str],
) -> str:
    nav = category["nav"]
    category_route = nav["slug"]
    detail_route = f"{category_route}/{card['slug']}"
    template = (GUN_SRC / "play-body.html").read_text(encoding="utf-8-sig")
    body = template.replace(
        "{{BREADCRUMBS}}",
        breadcrumbs([("首页", ""), (nav["label"], category_route), (card["title"], detail_route), ("人机对战", None)], url_for),
    ).replace(
        "{{GAME_TABS}}",
        game_tabs(url_for(detail_route), url_for(route), "play", game_name=card["title"], handbook_label="游戏介绍"),
    )

    def asset(path: str) -> str:
        return asset_prefix(route) + path

    extra_head = "\n".join(
        [
            f'<link rel="stylesheet" href="{esc(asset("assets/games/punch/punch.css"))}">',
            f'<link rel="stylesheet" href="{esc(asset("assets/games/gun/gun.css"))}">',
            f'<script src="{esc(asset("assets/games/gun/gun-rules.js"))}" defer></script>',
            f'<script src="{esc(asset("assets/games/gun/gun-ai.js"))}" defer></script>',
            f'<script src="{esc(asset("assets/games/gun/gun-controller.js"))}" defer></script>',
            f'<script src="{esc(asset("assets/games/gun/gun-ui.js"))}" defer></script>',
        ]
    )
    return layout(
        site=site,
        title=f"{card['title']} · 人机对战",
        description=card["summary"],
        body=body,
        active_slug=nav["slug"],
        asset_url=asset,
        url_for=url_for,
        body_class="page-gun-play",
        extra_head=extra_head,
    )


def render_linear_solver_page(
    site: Dict[str, Any],
    category: Dict[str, Any],
    card: Dict[str, Any],
    card_index: int,
    route: str,
    url_for: Callable[[str], str],
) -> str:
    nav = category["nav"]
    category_route = nav["slug"]
    slug = card["slug"]
    template = (TOOLS_SRC / "body.html").read_text(encoding="utf-8-sig")

    badge = status_badge(card["status"])
    header = f"""
<header class="detail-head ls-tool-head">
  <div class="detail-meta">
    {badge}
    <span class="meta-separator" aria-hidden="true"></span>
    <span class="meta-item">{icon('calendar')} {esc(card["year"])}</span>
    <span class="meta-separator" aria-hidden="true"></span>
    <span class="meta-item">{esc(nav["code"])} / {card_index + 1:02d}</span>
  </div>
  <h1>{esc(card["title"])}</h1>
  <p class="detail-summary">{esc(card["summary"])}</p>
  {tag_list(card["tags"])}
</header>
"""
    about = "".join(f"<p>{esc(paragraph)}</p>" for paragraph in card["body"])
    notes = "".join(f"<li>{esc(note)}</li>" for note in card["notes"])
    facts = f"""
<section class="info-card panel" aria-labelledby="ls-facts-title">
  <p class="side-eyebrow">TOOL SHEET</p>
  <h2 class="aside-title" id="ls-facts-title">工具档案</h2>
  <dl class="fact-list">
    <div class="fact-row"><dt>状态</dt><dd>{badge}</dd></div>
    <div class="fact-row"><dt>年份</dt><dd>{esc(card["year"])}</dd></div>
    <div class="fact-row"><dt>所属栏目</dt><dd><a href="{esc(url_for(category_route))}">{esc(nav["label"])}</a></dd></div>
    <div class="fact-row"><dt>工具标识</dt><dd><code>{esc(slug)}</code></dd></div>
    <div class="fact-row"><dt>站内位置</dt><dd><code>{esc(category_route)}/{esc(slug)}/</code></dd></div>
  </dl>
</section>
"""
    toc_items = [
        ("about", "关于工具"),
        ("solver", "输入与算法"),
        ("process", "求解过程"),
        ("tests", "内置校验"),
        ("notes", card["notesTitle"]),
    ]
    toc_links = []
    for index, (anchor, label) in enumerate(toc_items):
        active = ' is-active' if index == 0 else ""
        toc_links.append(
            f'<li><a class="toc-link{active}" data-spy-link href="#{anchor}">{esc(label)}</a></li>'
        )
    toc = f"""
<section class="toc-card panel" aria-labelledby="ls-toc-title">
  <p class="toc-eyebrow">ON THIS PAGE</p>
  <h2 class="toc-title" id="ls-toc-title">本页目录</h2>
  <nav aria-label="本页目录"><ul class="toc-nav">{''.join(toc_links)}</ul></nav>
</section>
"""
    back_link = (
        f'<a class="btn btn--secondary" href="{esc(url_for(category_route))}">'
        f'{icon("arrow-right")} 返回{esc(nav["label"])}</a>'
    )
    body = (
        template.replace("{{BREADCRUMBS}}", breadcrumbs([("首页", ""), (nav["label"], category_route), (card["title"], None)], url_for))
        .replace("{{CARD_PALETTE}}", esc(card["palette"]))
        .replace("{{TOOL_HEADER}}", header)
        .replace("{{ABOUT_BODY}}", about)
        .replace("{{NOTES_TITLE}}", esc(card["notesTitle"]))
        .replace("{{NOTES_LIST}}", f'<ul class="note-list">{notes}</ul>')
        .replace("{{RETURN_LINK}}", back_link)
        .replace("{{FACTS_CARD}}", facts)
        .replace("{{TOC_CARD}}", toc)
    )

    def asset(path: str) -> str:
        return asset_prefix(route) + path

    extra_head = "\n".join(
        [
            f'<link rel="stylesheet" href="{esc(asset("assets/tools/linear-system-solver/linear-solver.css"))}">',
            f'<script src="{esc(asset("assets/tools/linear-system-solver/linear-solver.js"))}" defer></script>',
            f'<script src="{esc(asset("assets/tools/linear-system-solver/cases.js"))}" defer></script>',
            f'<script src="{esc(asset("assets/tools/linear-system-solver/verifier.js"))}" defer></script>',
            f'<script src="{esc(asset("assets/tools/linear-system-solver/ui.js"))}" defer></script>',
        ]
    )
    return layout(
        site=site,
        title=card["title"],
        description=card["summary"],
        body=body,
        active_slug=nav["slug"],
        asset_url=asset,
        url_for=url_for,
        body_class="page-tool page-linear-solver",
        extra_head=extra_head,
    )


def render_card(
    card: Dict[str, Any],
    index: int,
    category: Dict[str, Any],
    url_for: Callable[[str], str],
) -> str:
    nav = category["nav"]
    href = url_for(f"{nav['slug']}/{card['slug']}")
    title = esc(card["title"])
    actions = []
    if card.get("gameId") in ("punch", "gun"):
        play_href = url_for(f"{nav['slug']}/{card['slug']}/play")
        actions.append(
            f'<a class="card-play-link" href="{esc(play_href)}" aria-label="开始《{title}》人机对战"><span>开始对战</span>{icon("play")}</a>'
        )
    if card["externalUrl"]:
        actions.append(
            f'<a class="project-card__external" href="{esc(card["externalUrl"])}" target="_blank" '
            f'rel="noopener noreferrer" aria-label="打开《{title}》外部项目（新标签页）">外链 {icon("arrow-up-right")}</a>'
        )
    detail_label = "打开工具" if card.get("toolId") == "linear-system-solver" else "查看详情"
    actions.append(
        f'<a class="card-detail-link" href="{esc(href)}" aria-label="打开《{title}》"><span>{detail_label}</span>{icon("arrow-right")}</a>'
    )
    return f"""
<article class="project-card palette-{esc(card['palette'])}" data-status="{STATUS_CLASS[card['status']]}">
  <div class="project-card__cap">
    <span class="project-card__serial"><span>{esc(nav["code"])}</span><strong>{index:02d}</strong></span>
    {status_badge(card["status"])}
  </div>
  <div class="project-card__body">
    <h2 class="project-card__title"><a class="project-card__link" href="{esc(href)}">{title}</a></h2>
    <p class="project-card__summary">{esc(card["summary"])}</p>
    {tag_list(card["tags"])}
  </div>
  <div class="project-card__footer">
    <span class="project-card__year">{icon('calendar')}<span>{esc(card["year"])}</span></span>
    <div class="project-card__actions">{''.join(actions)}</div>
  </div>
</article>
"""


def render_category_page(
    site: Dict[str, Any],
    category: Dict[str, Any],
    route: str,
    url_for: Callable[[str], str],
) -> str:
    nav = category["nav"]
    data = category["data"]
    cards = data["cards"]
    palette = nav["palette"]
    if cards:
        cards_html = f'<div class="card-grid">{"".join(render_card(card, i, category, url_for) for i, card in enumerate(cards, start=1))}</div>'
    else:
        cards_html = f"""
<div class="empty-state panel">
  <span class="empty-state__icon">{icon('spark')}</span>
  <h2>这里还在等第一张卡片</h2>
  <p>栏目已经准备好了。在 <code>{esc(nav['dataFile'])}</code> 的 cards 中添入第一条内容，再重新构建即可。</p>
  <a class="btn btn--primary" href="{esc(url_for(''))}">先回到项目介绍 {icon('arrow-right')}</a>
</div>
"""

    body = f"""
<main id="main-content" class="site-main page-stage">
  <div class="container">
    {breadcrumbs([('首页', ''), (nav['label'], None)], url_for)}
    <header class="collection-hero panel palette-{esc(palette)}">
      <div class="collection-hero__copy">
        <p class="eyebrow">{esc(data["eyebrow"])}</p>
        <h1>{esc(nav["label"])}</h1>
        <p class="collection-hero__headline">{esc(data["headline"])}</p>
        <p class="collection-hero__intro">{esc(data["intro"])}</p>
      </div>
      <div class="collection-hero__art" aria-hidden="true">
        <div class="collection-emblem">{icon(nav["icon"])}</div>
        <p class="collection-count"><strong>{len(cards):02d}</strong><span>个条目</span></p>
      </div>
    </header>

    <section class="cards-section" aria-labelledby="collection-heading">
      <div class="section-heading">
        <div>
          <p class="section-kicker">COLLECTION / 条目列表</p>
          <h2 id="collection-heading">全部条目</h2>
        </div>
        <p class="section-tally">共 <strong>{len(cards)}</strong> 个条目 <span aria-hidden="true">·</span> 按录入顺序</p>
      </div>
      {cards_html}
    </section>

    <aside class="collection-footnote" role="note">
      {icon('spark')}
      <p><strong>栏目说明</strong><span>{esc(data["note"])}</span></p>
    </aside>
  </div>
</main>
"""
    return layout(
        site=site,
        title=nav["label"],
        description=data["intro"],
        body=body,
        active_slug=nav["slug"],
        asset_url=lambda path: asset_prefix(route) + path,
        url_for=url_for,
        body_class="page-collection",
    )


def turn_link(
    target_route: str,
    label: str,
    title: str,
    direction: str,
    url_for: Callable[[str], str],
) -> str:
    arrow_before = icon("arrow-left") if direction == "prev" else ""
    arrow_after = icon("arrow-right") if direction == "next" else ""
    return (
        f'<a class="turn-link turn-link--{direction}" href="{esc(url_for(target_route))}">'
        f'<span class="turn-link__label">{arrow_before}<span>{esc(label)}</span>{arrow_after}</span>'
        f'<span class="turn-link__title">{esc(title)}</span></a>'
    )


def render_detail_page(
    site: Dict[str, Any],
    category: Dict[str, Any],
    card: Dict[str, Any],
    card_index: int,
    route: str,
    url_for: Callable[[str], str],
) -> str:
    nav = category["nav"]
    cards = category["data"]["cards"]
    slug = card["slug"]
    category_route = nav["slug"]
    is_punch = card.get("gameId") == "punch"
    is_gun = card.get("gameId") == "gun"
    is_game = is_punch or is_gun
    play_href = url_for(f"{category_route}/{slug}/play") if is_game else ""
    tabs_html = (
        game_tabs(
            url_for(f"{category_route}/{slug}"),
            play_href,
            "handbook",
            game_name="打枪" if is_gun else "打拳",
            handbook_label="游戏介绍" if is_gun else "玩家手册",
        )
        if is_game else ""
    )
    manual_html = (
        render_punch_rulebook() if is_punch
        else (render_gun_rulebook() if is_gun else "")
    )
    if is_punch:
        extra_head = f'<link rel="stylesheet" href="{esc(asset_prefix(route) + "assets/games/punch/punch.css")}">'
    elif is_gun:
        extra_head = "\n".join(
            [
                f'<link rel="stylesheet" href="{esc(asset_prefix(route) + "assets/games/punch/punch.css")}">',
                f'<link rel="stylesheet" href="{esc(asset_prefix(route) + "assets/games/gun/gun.css")}">',
            ]
        )
    else:
        extra_head = ""
    head_play = (
        f'<div class="punch-detail-cta"><a class="btn btn--primary" href="{esc(play_href)}">{icon("play")} 开始人机对战</a>'
        '<span>' + ('1 名人类玩家 · 1–6 个机器人 · 同时提交 · 分步结算' if is_gun else '1 名人类玩家 · 1–6 个机器人 · 无需联网') + '</span></div>'
        if is_game else ""
    )
    manual_toc = (
        f'<li><a class="toc-link" data-spy-link href="#manual">{"完整游戏介绍" if is_gun else "完整玩家手册"}</a></li>' if is_game else ""
    )
    entry_eyebrow = "PLAY / 本地人机对战" if is_game else "ENTRY / 项目入口"
    entry_title = "开始对战" if is_game else "项目入口"
    entry_toc_label = "开始对战" if is_game else "项目入口"
    body_paragraphs = "".join(f"<p>{esc(paragraph)}</p>" for paragraph in card["body"])
    note_items = "".join(f"<li>{esc(note)}</li>" for note in card["notes"])
    facts_badge = status_badge(card["status"])
    entry_note = esc(card["entryNote"])
    if is_game:
        entry_action = (
            f'<a class="btn btn--primary" href="{esc(play_href)}">进入人机对战 {icon("arrow-right")}</a>'
        )
    elif card["externalUrl"]:
        entry_action = (
            f'<a class="btn btn--primary" href="{esc(card["externalUrl"])}" target="_blank" rel="noopener noreferrer">'
            f'打开外部项目 {icon("arrow-up-right")}</a>'
        )
    else:
        entry_action = (
            f'<a class="btn btn--secondary" href="{esc(url_for(category_route))}">'
            f'返回{esc(nav["label"])} {icon("arrow-right")}</a>'
        )

    if card_index > 0:
        previous = cards[card_index - 1]
        previous_route = f"{category_route}/{previous['slug']}"
        prev_link = turn_link(previous_route, "上一个条目", previous["title"], "prev", url_for)
    else:
        prev_link = turn_link(category_route, "返回栏目", f"查看全部{nav['label']}", "prev", url_for)
    if card_index + 1 < len(cards):
        following = cards[card_index + 1]
        following_route = f"{category_route}/{following['slug']}"
        next_link = turn_link(following_route, "下一个条目", following["title"], "next", url_for)
    else:
        next_link = turn_link(category_route, "返回栏目", f"查看全部{nav['label']}", "next", url_for)

    body = f"""
<main id="main-content" class="site-main page-stage">
  <div class="container">
    {breadcrumbs([('首页', ''), (nav['label'], category_route), (card['title'], None)], url_for)}
    <div class="detail-layout">
      <article class="detail-article panel palette-{esc(card['palette'])}">
{tabs_html}
        <header class="detail-head">
          <div class="detail-meta">
            {facts_badge}
            <span class="meta-separator" aria-hidden="true"></span>
            <span class="meta-item">{icon('calendar')} {esc(card["year"])}</span>
            <span class="meta-separator" aria-hidden="true"></span>
            <span class="meta-item">{esc(nav["code"])} / {card_index + 1:02d}</span>
          </div>
          <h1>{esc(card["title"])}</h1>
          <p class="detail-summary">{esc(card["summary"])}</p>
          {tag_list(card["tags"])}
{head_play}
        </header>

        <div class="doc-divider" role="presentation"></div>

        <section class="detail-section" id="about">
          <h2>项目小记</h2>
          {body_paragraphs}
        </section>

{manual_html}

        <section class="detail-section" id="notes">
          <h2>{esc(card["notesTitle"])}</h2>
          <ul class="note-list">{note_items}</ul>
        </section>

        <section class="entry-box" id="entry" aria-labelledby="entry-title">
          <div class="entry-box__copy">
            <p class="eyebrow">{esc(entry_eyebrow)}</p>
            <h2 id="entry-title">{esc(entry_title)}</h2>
            <p>{entry_note}</p>
          </div>
          <div class="entry-box__action">{entry_action}</div>
        </section>

        <nav class="detail-turn" aria-label="同栏目条目">
          {prev_link}
          {next_link}
        </nav>
      </article>

      <aside class="detail-aside" aria-label="条目信息与页面目录">
        <section class="info-card panel" aria-labelledby="facts-title">
          <p class="side-eyebrow">FACT SHEET</p>
          <h2 class="aside-title" id="facts-title">条目档案</h2>
          <dl class="fact-list">
            <div class="fact-row"><dt>状态</dt><dd>{facts_badge}</dd></div>
            <div class="fact-row"><dt>年份</dt><dd>{esc(card["year"])}</dd></div>
            <div class="fact-row"><dt>所属栏目</dt><dd><a href="{esc(url_for(category_route))}">{esc(nav["label"])}</a></dd></div>
            <div class="fact-row"><dt>条目标识</dt><dd><code>{esc(slug)}</code></dd></div>
            <div class="fact-row"><dt>站内位置</dt><dd><code>{esc(category_route)}/{esc(slug)}/</code></dd></div>
          </dl>
        </section>

        <section class="toc-card panel" aria-labelledby="detail-toc-title">
          <p class="toc-eyebrow">ON THIS PAGE</p>
          <h2 class="toc-title" id="detail-toc-title">本页目录</h2>
          <nav aria-label="本页目录">
            <ul class="toc-nav">
              <li><a class="toc-link is-active" data-spy-link href="#about">项目小记</a></li>
{manual_toc}
              <li><a class="toc-link" data-spy-link href="#notes">{esc(card["notesTitle"])}</a></li>
              <li><a class="toc-link" data-spy-link href="#entry">{esc(entry_toc_label)}</a></li>
            </ul>
          </nav>
        </section>
      </aside>
    </div>
  </div>
</main>
"""
    return layout(
        site=site,
        title=f"{card['title']} · {nav['label']}",
        description=card["summary"],
        body=body,
        active_slug=nav["slug"],
        asset_url=lambda path: asset_prefix(route) + path,
        url_for=url_for,
        body_class="page-detail",
        extra_head=extra_head,
    )


def render_not_found(site: Dict[str, Any]) -> str:
    url_for = lambda target: absolute_url(site, target)
    intro_slug = next(item["slug"] for item in site["nav"] if item["type"] == "intro")
    base_assets = site["basePath"].rstrip("/") + "/"
    body = f"""
<main id="main-content" class="site-main page-stage">
  <div class="container">
    <section class="not-found panel">
      <div class="not-found__code" aria-hidden="true">404</div>
      <p class="eyebrow">LOST BY THE LAKE</p>
      <h1>这一页跑去等雪了。</h1>
      <p class="not-found__lead">没有找到你访问的地址。可能是链接写得不太一样，或者这份内容还没有被收录。</p>
      <div class="not-found__actions">
        <a class="btn btn--primary" href="{esc(url_for(''))}">回到首页 {icon('arrow-right')}</a>
        <a class="btn btn--secondary" href="{esc(url_for(intro_slug))}">看看项目介绍</a>
      </div>
    </section>
  </div>
</main>
"""
    return layout(
        site=site,
        title="页面未找到",
        description="没有找到这个页面，回到皐月ノPROJECT首页继续浏览。",
        body=body,
        active_slug=None,
        asset_url=lambda path: base_assets + path,
        url_for=url_for,
        body_class="page-not-found",
    )


def build_html_outputs() -> Tuple[Dict[str, Any], Dict[str, str]]:
    site, intro, categories = load_content()
    outputs: Dict[str, str] = {}
    intro_slug = next(item["slug"] for item in site["nav"] if item["type"] == "intro")

    for route in ("", intro_slug):
        url_for = lambda target, current=route: relative_url(current, target)
        outputs["index.html" if route == "" else f"{route}/index.html"] = render_intro_page(
            site, intro, categories, route, url_for
        )

    for category in categories:
        nav = category["nav"]
        category_route = nav["slug"]
        url_for = lambda target, current=category_route: relative_url(current, target)
        outputs[f"{category_route}/index.html"] = render_category_page(
            site, category, category_route, url_for
        )
        for index, card in enumerate(category["data"]["cards"]):
            detail_route = f"{category_route}/{card['slug']}"
            detail_url_for = lambda target, current=detail_route: relative_url(current, target)
            if card.get("toolId") == "linear-system-solver":
                outputs[f"{detail_route}/index.html"] = render_linear_solver_page(
                    site, category, card, index, detail_route, detail_url_for
                )
            else:
                outputs[f"{detail_route}/index.html"] = render_detail_page(
                    site, category, card, index, detail_route, detail_url_for
                )
            if card.get("gameId") == "punch":
                play_route = f"{detail_route}/play"
                play_url_for = lambda target, current=play_route: relative_url(current, target)
                outputs[f"{play_route}/index.html"] = render_punch_play_page(
                    site, category, card, play_route, play_url_for
                )
            elif card.get("gameId") == "gun":
                play_route = f"{detail_route}/play"
                play_url_for = lambda target, current=play_route: relative_url(current, target)
                outputs[f"{play_route}/index.html"] = render_gun_play_page(
                    site, category, card, play_route, play_url_for
                )

    outputs["404.html"] = render_not_found(site)
    return site, outputs


def write_text(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)


def manifest_text(files: Iterable[str]) -> str:
    return json.dumps({"generatedBy": "tools/build.py", "files": sorted(files)}, ensure_ascii=False, indent=2) + "\n"


def is_generated_relative(rel: str) -> bool:
    """Allow cleanup only of paths this builder owns."""
    if rel in ("404.html", ".nojekyll"):
        return True
    if rel == "index.html":
        return True
    parts = rel.split("/")
    if len(parts) == 2 and parts[1] == "index.html":
        return SLUG_RE.fullmatch(parts[0]) is not None
    if len(parts) == 3 and parts[2] == "index.html":
        return SLUG_RE.fullmatch(parts[0]) is not None and SLUG_RE.fullmatch(parts[1]) is not None
    if len(parts) == 4 and parts[3] == "index.html":
        return (
            SLUG_RE.fullmatch(parts[0]) is not None
            and SLUG_RE.fullmatch(parts[1]) is not None
            and SLUG_RE.fullmatch(parts[2]) is not None
        )
    return False


def read_old_manifest(target: Path) -> List[str]:
    path = target / MANIFEST_NAME
    if not path.is_file():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        files = data.get("files", [])
        return [item for item in files if isinstance(item, str)]
    except (OSError, json.JSONDecodeError, AttributeError):
        return []


def build_to_directory(target: Path, outputs: Dict[str, str], copy_assets: bool) -> None:
    target = target.resolve()
    target.mkdir(parents=True, exist_ok=True)
    new_files = set(outputs.keys()) | {".nojekyll"}
    old_files = read_old_manifest(target)

    for rel in old_files:
        if rel in new_files or not is_generated_relative(rel):
            continue
        candidate = (target / rel).resolve()
        try:
            candidate.relative_to(target)
        except ValueError:
            continue
        if candidate.is_file():
            candidate.unlink()
            parent = candidate.parent
            while parent != target and parent.is_dir():
                try:
                    next(parent.iterdir())
                except StopIteration:
                    parent.rmdir()
                    parent = parent.parent
                else:
                    break

    for rel, text in outputs.items():
        need(is_generated_relative(rel), f"内部错误：非法的输出路径 {rel}")
        write_text(target / rel, text)
    write_text(target / ".nojekyll", "")
    write_text(target / MANIFEST_NAME, manifest_text(new_files))

    if copy_assets:
        for directory in ("assets", "data"):
            destination = target / directory
            shutil.copytree(ROOT / directory, destination, dirs_exist_ok=True)


def check_root_outputs(outputs: Dict[str, str]) -> List[str]:
    problems: List[str] = []
    for rel, text in outputs.items():
        path = ROOT / rel
        if not path.is_file():
            problems.append(f"缺少 {rel}")
            continue
        with path.open("r", encoding="utf-8", newline="") as handle:
            if handle.read() != text:
                problems.append(f"内容未同步：{rel}")
    if not (ROOT / ".nojekyll").is_file():
        problems.append("缺少 .nojekyll")
    expected_manifest = manifest_text(set(outputs.keys()) | {".nojekyll"})
    manifest_path = ROOT / MANIFEST_NAME
    if not manifest_path.is_file() or manifest_path.read_text(encoding="utf-8") != expected_manifest:
        problems.append(f"{MANIFEST_NAME} 未同步")
    return problems


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Build 皐月ノPROJECT static pages from data/*.js")
    parser.add_argument("--output", type=Path, help="write a clean deploy bundle to this directory (for example _site)")
    parser.add_argument("--check", action="store_true", help="check that committed generated files are in sync")
    args = parser.parse_args(argv)
    if args.output and args.check:
        parser.error("--output 和 --check 不能同时使用")
    try:
        site, outputs = build_html_outputs()
        if args.check:
            problems = check_root_outputs(outputs)
            if problems:
                print("Generated files are out of sync:", file=sys.stderr)
                for problem in problems:
                    print("  - " + problem, file=sys.stderr)
                return 1
            print(f"OK: {len(outputs)} generated HTML files match data/*.js")
            return 0
        if args.output:
            target = args.output if args.output.is_absolute() else (Path.cwd() / args.output)
            build_to_directory(target, outputs, copy_assets=True)
            print(f"Built {len(outputs)} HTML pages into {target.resolve()} (clean deploy bundle)")
        else:
            build_to_directory(ROOT, outputs, copy_assets=False)
            print(f"Built {len(outputs)} HTML pages into {ROOT}")
        for rel in sorted(outputs):
            print("  " + rel)
        print(f"Site: {site['siteName']} · {site['basePath']}/")
        return 0
    except BuildError as exc:
        print(f"Build failed: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
