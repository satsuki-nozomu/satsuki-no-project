"""A tiny, deterministic Markdown subset renderer for 《打拳》玩家手册.

The manual uses only a small, fixed subset of Markdown:
ATX headings, paragraphs with two-space hard breaks, blockquotes, ordered and
unordered lists, pipe tables, horizontal rules, bold spans and inline code.
No third-party package is needed, so the same code runs locally and in CI.
"""

from __future__ import annotations

import html
import re
from dataclasses import dataclass, field
from typing import Dict, List, Tuple


@dataclass
class ManualResult:
    html: str
    toc: List[Dict[str, str | int]] = field(default_factory=list)
    stats: Dict[str, int] = field(default_factory=dict)


class _Renderer:
    def __init__(self, heading_offset: int = 1):
        self.heading_offset = heading_offset
        self.heading_counts: Dict[int, int] = {}
        self.section_counter = 0
        self.subsection_counter = 0
        self.toc: List[Dict[str, str | int]] = []
        self.stats = {"headings": 0, "tables": 0, "table_rows": 0, "blockquotes": 0, "list_items": 0, "faq_questions": 0}

    def inline(self, text: str) -> str:
        escaped = html.escape(text.strip(), quote=False)
        escaped = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", escaped)
        escaped = re.sub(r"`([^`]+)`", r"<code>\1</code>", escaped)
        if re.match(r"^<strong>Q\d+：", escaped):
            self.stats["faq_questions"] += 1
        return escaped

    @staticmethod
    def is_table_separator(line: str) -> bool:
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        return bool(cells) and all(re.fullmatch(r":?-{3,}:?", c) for c in cells)

    @staticmethod
    def table_cells(line: str) -> List[str]:
        return [c.strip() for c in line.strip().strip("|").split("|")]

    def render_table(self, table_lines: List[str]) -> str:
        if len(table_lines) < 2 or not self.is_table_separator(table_lines[1]):
            # Not a valid pipe table — fall back to a paragraph so content is never lost silently.
            return "<p>" + "<br>".join(self.inline(line) for line in table_lines) + "</p>"
        headers = self.table_cells(table_lines[0])
        width = len(headers)
        rows = []
        for raw in table_lines[2:]:
            cells = self.table_cells(raw)
            if len(cells) < width:
                cells += [""] * (width - len(cells))
            if len(cells) > width:
                cells = cells[: width - 1] + [" / ".join(cells[width - 1 :])]
            rows.append(cells)
        head_html = "".join(f'<th scope="col">{self.inline(cell)}</th>' for cell in headers)
        body_html = "".join(
            "<tr>" + "".join(f"<td>{self.inline(cell)}</td>" for cell in row) + "</tr>" for row in rows
        )
        self.stats["tables"] += 1
        self.stats["table_rows"] += len(rows)
        return (
            '<div class="md-table-wrap" tabindex="0" role="region" aria-label="可横向滚动的规则表格">'
            f'<table class="md-table md-cols-{width}"><thead><tr>{head_html}</tr></thead><tbody>{body_html}</tbody></table></div>'
        )

    def heading_id(self, original_level: int) -> str:
        if original_level == 1:
            return "punch-manual-title"
        if original_level == 2:
            self.section_counter += 1
            self.subsection_counter = 0
            return f"manual-section-{self.section_counter}"
        if original_level == 3:
            self.subsection_counter += 1
            return f"manual-section-{self.section_counter}-{self.subsection_counter}"
        number = self.heading_counts.get(original_level, 0) + 1
        self.heading_counts[original_level] = number
        return f"manual-heading-{original_level}-{number}"

    def render_heading(self, original_level: int, text: str) -> str:
        level = min(6, original_level + self.heading_offset)
        ident = self.heading_id(original_level)
        classes = ["md-heading", f"md-h{original_level}"]
        if original_level == 1:
            classes.append("punch-manual__title")
        self.stats["headings"] += 1
        if original_level == 2:
            self.toc.append({"id": ident, "label": text, "level": original_level})
        return f'<h{level} id="{ident}" class="{" ".join(classes)}">{self.inline(text)}</h{level}>'

    def is_block_start(self, lines: List[str], index: int) -> bool:
        line = lines[index]
        stripped = line.strip()
        return bool(
            re.match(r"^#{1,6}\s+", stripped)
            or stripped == "---"
            or stripped.startswith("|")
            or stripped.startswith(">")
            or re.match(r"^[-*+]\s+", stripped)
            or re.match(r"^\d+\.\s+", stripped)
        )

    def render_blocks(self, lines: List[str], nested: bool = False) -> str:
        out: List[str] = []
        i = 0
        while i < len(lines):
            line = lines[i]
            stripped = line.strip()
            if not stripped:
                i += 1
                continue

            heading = re.match(r"^(#{1,6})\s+(.*)$", stripped)
            if heading:
                out.append(self.render_heading(len(heading.group(1)), heading.group(2).strip()))
                i += 1
                continue

            if re.fullmatch(r"-{3,}", stripped):
                out.append('<hr class="md-rule">')
                i += 1
                continue

            if stripped.startswith(">"):
                quote_lines: List[str] = []
                while i < len(lines) and lines[i].strip().startswith(">"):
                    content = lines[i].strip()[1:]
                    if content.startswith(" "):
                        content = content[1:]
                    quote_lines.append(content)
                    i += 1
                self.stats["blockquotes"] += 1
                out.append('<blockquote class="md-quote">' + self.render_blocks(quote_lines, nested=True) + "</blockquote>")
                continue

            if stripped.startswith("|"):
                table_lines: List[str] = []
                while i < len(lines) and lines[i].strip().startswith("|"):
                    table_lines.append(lines[i].strip())
                    i += 1
                out.append(self.render_table(table_lines))
                continue

            unordered = re.match(r"^[-*+]\s+(.*)$", stripped)
            if unordered:
                items: List[str] = []
                while i < len(lines):
                    m = re.match(r"^[-*+]\s+(.*)$", lines[i].strip())
                    if not m:
                        break
                    items.append(m.group(1).strip())
                    i += 1
                self.stats["list_items"] += len(items)
                out.append('<ul class="md-list">' + "".join(f"<li>{self.inline(item)}</li>" for item in items) + "</ul>")
                continue

            ordered = re.match(r"^(\d+)\.\s+(.*)$", stripped)
            if ordered:
                items = []
                while i < len(lines):
                    m = re.match(r"^(\d+)\.\s+(.*)$", lines[i].strip())
                    if not m:
                        break
                    items.append(m.group(2).strip())
                    i += 1
                self.stats["list_items"] += len(items)
                out.append('<ol class="md-list md-list--ordered">' + "".join(f"<li>{self.inline(item)}</li>" for item in items) + "</ol>")
                continue

            # Paragraph: collect until blank / a new block start. Two trailing spaces force a line break.
            para_lines: List[str] = []
            while i < len(lines) and lines[i].strip():
                if para_lines and self.is_block_start(lines, i):
                    break
                para_lines.append(lines[i])
                i += 1
            pieces: List[str] = []
            for index, raw in enumerate(para_lines):
                hard_break = raw.endswith("  ") and index < len(para_lines) - 1
                pieces.append(self.inline(raw))
                if hard_break:
                    pieces.append("<br>")
            out.append("<p>" + "".join(pieces) + "</p>")
        return "\n".join(out)


def render_manual(markdown_text: str, heading_offset: int = 1) -> ManualResult:
    renderer = _Renderer(heading_offset=heading_offset)
    lines = markdown_text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    fragment = renderer.render_blocks(lines)
    return ManualResult(html=fragment, toc=renderer.toc, stats=renderer.stats)
