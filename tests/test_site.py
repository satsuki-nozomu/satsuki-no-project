"""Content/build regression checks for the static site. Standard library only."""

from __future__ import annotations

import hashlib
import re
import sys
import unittest
from html.parser import HTMLParser
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import build  # noqa: E402
import md_lite  # noqa: E402


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts = []

    def handle_data(self, data: str) -> None:
        self.parts.append(data)


class PunchContentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.manual_bytes = (ROOT / "games-src" / "punch" / "manual.md").read_bytes()
        cls.manual = cls.manual_bytes.decode("utf-8")
        cls.rendered = md_lite.render_manual(cls.manual, heading_offset=1)
        cls.site, cls.outputs = build.build_html_outputs()

    def test_manual_source_is_the_current_published_revision(self) -> None:
        digest = hashlib.sha256(self.manual_bytes).hexdigest()
        self.assertEqual(digest, "3fa6226706dac95a7e017b11b2973c81585ed6e6f2ff3cdc5a74ef3ac635629b")
        self.assertEqual(len(self.manual.splitlines()), 365)

    def test_every_manual_word_character_survives_to_html(self) -> None:
        extractor = _TextExtractor()
        extractor.feed(self.rendered.html)
        text = "".join(extractor.parts)
        source_without_ol_numbers = "\n".join(
            re.sub(r"^\s*\d+\.\s+", "", line) for line in self.manual.splitlines()
        )
        self.assertEqual(
            re.findall(r"\w", text),
            re.findall(r"\w", source_without_ol_numbers),
            "rendered handbook must preserve all manual text",
        )

    def test_manual_structure_is_complete(self) -> None:
        self.assertEqual(self.rendered.stats["headings"], 21)
        self.assertEqual(self.rendered.stats["tables"], 5)
        self.assertEqual(self.rendered.stats["table_rows"], 29)
        self.assertEqual(self.rendered.stats["faq_questions"], 40)
        self.assertEqual(len(self.rendered.toc), 10)
        for heading in (
            "4.2 武器一览表",
            "4.4 瞄准类武器",
            "5.3 金指 debuff 的特殊性",
            "六、3D 空间与移动",
            "十、FAQ",
        ):
            self.assertIn(heading, self.rendered.html)

    def test_public_manual_has_no_development_or_handoff_notes(self) -> None:
        rulebook = build.render_punch_rulebook()
        self.assertIn('id="manual"', rulebook)
        for public_exclusion in ("待确认问题", "实现口径", "rule-notes", "PUNCH_RULE_QUESTIONS", "随任务"):
            self.assertNotIn(public_exclusion, rulebook)

    def test_builder_generates_handbook_and_play_pages(self) -> None:
        detail = self.outputs["games/da-quan/index.html"]
        play = self.outputs["games/da-quan/play/index.html"]
        self.assertIn("打拳", detail)
        self.assertIn("punch.css", detail)
        self.assertIn('href="play/"', detail)
        self.assertIn("《打拳》玩家手册", detail)
        self.assertIn('id="punch-manual-title"', detail)
        self.assertIn('id="manual-section-4-2"', detail)
        self.assertEqual(detail.count('class="md-table md-cols-'), 5)
        self.assertNotIn('rule-notes-table', detail)
        self.assertNotIn("待确认问题", detail)
        for asset in ("rules.js", "ai.js", "controller.js", "ui.js", "punch.css"):
            self.assertIn(asset, play)
        for element_id in (
            "punch-setup",
            "punch-arena",
            "punch-command-body",
            "punch-order-body",
            "punch-players-body",
            "punch-board-body",
            "punch-log",
            "punch-progress-note",
            "punch-my-weapon",
            "punch-action-dialog",
            "punch-hard-mode",
            "punch-log-playback",
            "punch-log-skip",
        ):
            self.assertIn(f'id="{element_id}"', play)
        self.assertIn("../../../assets/games/punch/rules.js", play)
        self.assertIn('href="../"', play)
        self.assertIn('href="./"', play)
        self.assertIn("games/da-quan/play/index.html", self.outputs)
        self.assertIn("装弹只能在地面（H0）进行", detail)
        self.assertIn("困难模式", detail)
        self.assertIn("在自己之后被淘汰的玩家数", detail)
        self.assertIn("跳过本回合日志播放", play)
        self.assertIn("可用武器按等级", play)
        self.assertIn("本回合有多名机器人获胜", play)
        rules_js = (ROOT / "assets" / "games" / "punch" / "rules.js").read_text(encoding="utf-8")
        self.assertIn("allowUnarmedSwitch: false", rules_js)

    def test_removed_placeholder_cards_and_updated_public_copy(self) -> None:
        for removed in ("games/slate-solitaire/index.html", "games/lamp-path/index.html", "games/night-train-notes/index.html"):
            self.assertNotIn(removed, self.outputs)
        games_list = self.outputs["games/index.html"]
        for gone in ("霜窗接龙", "灯影寻径", "夜行列车记录"):
            self.assertNotIn(gone, games_list)
        home = self.outputs["index.html"]
        self.assertIn("DSH 辅助", home)
        self.assertNotIn("亲手打包", home)
        self.assertNotIn("占位", home)
        hap = self.outputs["hap-projects/ebookreader/index.html"]
        for stale in ("v1.4.0", "API 12", "尚未在真机", "当前版本"):
            self.assertNotIn(stale, hap)
        self.assertIn("文件夹", hap)
        self.assertIn("本地背景音乐", hap)


class GunContentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.manual = (ROOT / "games-src" / "gun" / "manual.md").read_text(encoding="utf-8")
        cls.rendered = md_lite.render_manual(cls.manual, heading_offset=1)
        cls.site, cls.outputs = build.build_html_outputs()

    def test_manual_source_is_complete(self) -> None:
        self.assertEqual(self.rendered.stats["headings"], 13)
        self.assertEqual(self.rendered.stats["tables"], 7)
        self.assertEqual(self.rendered.stats["table_rows"], 39)
        self.assertEqual(self.rendered.stats["faq_questions"], 15)
        self.assertEqual(len(self.rendered.toc), 8)
        for heading in (
            "一、游戏概述",
            "二、每回合流程",
            "3.2 防御",
            "3.4 最大值规则",
            "四、炸弹",
            "五、普通子弹与炸弹的结算顺序",
            "六、出局与排名",
            "八、FAQ",
        ):
            self.assertIn(heading, self.rendered.html)

    def test_manual_keeps_every_character_and_required_topics(self) -> None:
        extractor = _TextExtractor()
        extractor.feed(self.rendered.html)
        text = "".join(extractor.parts)
        source_without_ol_numbers = "\n".join(
            re.sub(r"^\s*\d+\.\s+", "", line) for line in self.manual.splitlines()
        )
        self.assertEqual(
            re.findall(r"\w", text),
            re.findall(r"\w", source_without_ol_numbers),
            "rendered handbook must preserve all manual text",
        )
        for phrase in (
            "超级防御", "最大值规则", "投弹抵消", "同一回合出局", "范围伤害",
            "0 发子弹",
        ):
            self.assertIn(phrase, text)

    def test_rulebook_is_collapsible_and_public_copy_is_clean(self) -> None:
        rulebook = build.render_gun_rulebook()
        self.assertIn('id="manual"', rulebook)
        self.assertEqual(rulebook.count('<details class="gun-rule-section"'), 8)
        self.assertEqual(rulebook.count("<details class=\"gun-rule-section\" id="), 8)
        self.assertIn("</details>", rulebook)
        for public_exclusion in ("待确认问题", "实现口径", "rule-notes", "GUN_RULE_QUESTIONS", "附件"):
            self.assertNotIn(public_exclusion, rulebook)

    def test_builder_generates_gun_handbook_and_play_pages(self) -> None:
        detail = self.outputs["games/da-qiang/index.html"]
        play = self.outputs["games/da-qiang/play/index.html"]
        listing = self.outputs["games/index.html"]
        self.assertIn("打枪", detail)
        self.assertIn("打枪", listing)
        self.assertIn('href="da-qiang/"', listing)
        self.assertIn("gun.css", detail)
        self.assertIn("punch.css", detail)
        self.assertIn('href="play/"', detail)
        self.assertIn("《打枪》玩家手册", detail)
        self.assertIn("游戏介绍", detail)
        self.assertIn('id="gun-manual-title"', detail)
        self.assertIn('id="manual-section-3"', detail)
        self.assertEqual(detail.count('class="md-table md-cols-'), 7)
        self.assertNotIn("待确认问题", detail)
        for asset in ("gun-rules.js", "gun-ai.js", "gun-controller.js", "gun-ui.js", "gun.css"):
            self.assertIn(asset, play)
        for element_id in (
            "gun-setup",
            "gun-arena",
            "gun-bot-count",
            "gun-difficulty",
            "gun-mode-basis",
            "gun-tie-rank",
            "gun-setup-speed",
            "gun-speed-toggle",
            "gun-start",
            "gun-restart",
            "gun-end",
            "gun-round-label",
            "gun-phase-summary",
            "gun-command-body",
            "gun-players-body",
            "gun-log",
            "gun-progress-note",
            "gun-shoot-dialog",
            "gun-shoot-options",
            "gun-shoot-confirm",
        ):
            self.assertIn(f'id="{element_id}"', play)
        self.assertIn("../../../assets/games/gun/gun-rules.js", play)
        self.assertIn('href="../"', play)
        self.assertIn("同时秘密提交", play)
        self.assertIn("统一公开结算", play)
        self.assertIn("高级规则选项", play)
        self.assertIn("结束对局", play)
        self.assertIn("对局进度不会保留", play)
        self.assertIn("games/da-qiang/play/index.html", self.outputs)

    def test_gun_public_assets_are_local_and_free_of_handoff_copy(self) -> None:
        for relative in (
            "assets/games/gun/gun-rules.js",
            "assets/games/gun/gun-ai.js",
            "assets/games/gun/gun-controller.js",
            "assets/games/gun/gun-ui.js",
            "assets/games/gun/gun.css",
        ):
            path = ROOT / relative
            self.assertTrue(path.exists(), relative)
            text = path.read_text(encoding="utf-8")
            for phrase in ("附件", "待确认", "回归测试", "开发中", "占位", "实现口径", "TODO", "测试数据"):
                self.assertNotIn(phrase, text, f"{relative}: {phrase}")


class LinearSolverSiteTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.site, cls.outputs = build.build_html_outputs()
        cls.tool = cls.outputs["tools/linear-system-solver/index.html"]

    def test_tools_category_and_solver_pages_are_generated(self) -> None:
        self.assertEqual(len([key for key in self.outputs if key.endswith(".html")]), 12)
        self.assertIn("tools/index.html", self.outputs)
        self.assertIn("tools/linear-system-solver/index.html", self.outputs)
        listing = self.outputs["tools/index.html"]
        self.assertIn("小工具", listing)
        self.assertIn("线性方程组求解器", listing)
        self.assertIn('href="linear-system-solver/"', listing)
        self.assertIn("打开工具", listing)
        self.assertIn("已完成", listing)
        self.assertIn("2026", listing)
        self.assertIn("线性方程组求解器｜皐月ノPROJECT", self.tool)

    def test_tools_nav_is_present_on_home_and_all_category_pages(self) -> None:
        for key in ("index.html", "project-intro/index.html", "games/index.html", "tools/index.html", "hap-projects/index.html"):
            html = self.outputs[key]
            if key == "index.html":
                needle = 'href="tools/"'
            elif key == "tools/index.html":
                needle = 'href="./"'
            else:
                needle = 'href="../tools/"'
            self.assertIn(needle, html, key)
            self.assertIn("小工具", html, key)

    def test_tool_page_has_the_full_local_solver_interface(self) -> None:
        for element_id in (
            "ls-form",
            "ls-n",
            "ls-example",
            "ls-matrix-editor",
            "ls-algorithm",
            "ls-precision",
            "ls-pivot-factor",
            "ls-tolerance",
            "ls-max-iterations",
            "ls-initial-vector",
            "ls-omega",
            "ls-solve",
            "ls-step-view",
            "ls-prev",
            "ls-next",
            "ls-play",
            "ls-reset",
            "ls-step-range",
            "ls-speed",
            "ls-result",
            "ls-run-tests",
            "ls-test-results",
        ):
            self.assertIn(f'id="{element_id}"', self.tool, element_id)
        for phrase in (
            "未知数个数",
            "示例 / 测试用例",
            "小数精度",
            "主元容差倍率",
            "收敛容差",
            "最大迭代次数",
            "初值向量",
            "松弛因子",
            "上一步",
            "下一步",
            "播放",
            "重置",
            "跳到某一步",
            "播放速度",
            "最终结果与验证",
            "运行测试用例",
            "10 组用例 · 20 次算法运行",
        ):
            self.assertIn(phrase, self.tool, phrase)
        self.assertNotIn("{{", self.tool)

    def test_public_pages_do_not_expose_development_handoff_copy(self) -> None:
        forbidden = (
            "附件", "test_cases.cpp", "test_runner.cpp", "out.txt", "run.txt",
            "写死", "回归测试", "回归用例", "交付", "开发中", "待确认", "占位",
            "TODO", "实现口径", "C++ 测试", "测试数据",
        )
        for rel, html in self.outputs.items():
            for phrase in forbidden:
                self.assertNotIn(phrase, html, f"{rel} 含有不应公开的说明：{phrase}")
        for asset in ("ui.js", "linear-solver.js", "cases.js", "verifier.js"):
            text = (ROOT / "assets" / "tools" / "linear-system-solver" / asset).read_text(encoding="utf-8")
            for phrase in ("附件", "test_cases.cpp", "test_runner.cpp", "写死", "回归测试"):
                self.assertNotIn(phrase, text, f"{asset} 不应包含公开源码里的内部说明：{phrase}")

    def test_tool_assets_are_local_and_exist(self) -> None:
        for asset in (
            "linear-solver.css",
            "linear-solver.js",
            "cases.js",
            "verifier.js",
            "ui.js",
        ):
            self.assertIn(f"../../assets/tools/linear-system-solver/{asset}", self.tool)
            self.assertTrue((ROOT / "assets" / "tools" / "linear-system-solver" / asset).is_file(), asset)
        self.assertTrue((ROOT / "tools-src" / "linear-system-solver" / "body.html").is_file())
        scripts = re.findall(r'<script[^>]+src="([^"]+)"', self.tool)
        self.assertTrue(scripts)
        for src in scripts:
            self.assertFalse(re.match(r"https?://", src), src)
        self.assertLess(self.tool.count("https://satsuki-nozomu.github.io"), 1)
        for name in (
            "列主元高斯消元法",
            "Doolittle LU 分解法",
            "Cholesky 分解法",
            "追赶法（Thomas）",
            "Jacobi 迭代法",
            "Gauss-Seidel 迭代法",
            "SOR 迭代法",
            "SSOR 迭代法",
        ):
            self.assertIn(name, (ROOT / "assets" / "tools" / "linear-system-solver" / "linear-solver.js").read_text(encoding="utf-8"), name)

    def test_solver_data_and_docs_record_attachment_structure(self) -> None:
        cases_js = (ROOT / "assets" / "tools" / "linear-system-solver" / "cases.js").read_text(encoding="utf-8")
        self.assertIn("10 组内置测试数据", cases_js)
        self.assertEqual(cases_js.count("id: '10b-gauss-seidel'"), 1)
        self.assertIn("SOR（omega = 0.0）", cases_js)
        self.assertIn("expected: '未收敛", cases_js)
        docs = (ROOT / "docs" / "LINEAR_SOLVER_ANALYSIS.md").read_text(encoding="utf-8")
        for phrase in ("1663", "885", "1141", "10 组用例、20 次算法运行", "13 次成功/收敛", "5 次预期失败", "2 次预期未收敛"):
            self.assertIn(phrase, docs)


if __name__ == "__main__":
    unittest.main()
