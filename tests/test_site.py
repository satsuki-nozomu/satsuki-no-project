"""Content/build regression checks for 《打拳》. Standard library only."""

from __future__ import annotations

import hashlib
import html
import json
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

    def test_manual_source_is_the_supplied_original(self) -> None:
        digest = hashlib.sha256(self.manual_bytes).hexdigest()
        self.assertEqual(digest, "076c01675f78a79cea687186372f91e8c034f6a0f298aa8e48937491bdb6f009")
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

    def test_rule_notes_are_rendered_separately_from_the_manual(self) -> None:
        notes = json.loads((ROOT / "games-src" / "punch" / "rule-notes.json").read_text(encoding="utf-8"))
        self.assertGreaterEqual(len(notes), 17)
        rulebook = build.render_punch_rulebook()
        self.assertIn('id="manual"', rulebook)
        self.assertIn("待确认问题与当前实现口径", rulebook)
        self.assertIn("这一节不是手册原文", rulebook)
        for note in notes:
            self.assertIn(html.escape(note["question"]), rulebook)
            self.assertIn(html.escape(note["switch"]), rulebook)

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
        self.assertIn('class="md-table rule-notes-table"', detail)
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
            "punch-action-dialog",
        ):
            self.assertIn(f'id="{element_id}"', play)
        self.assertIn("../../../assets/games/punch/rules.js", play)
        self.assertIn('href="../"', play)
        self.assertIn('href="./"', play)
        self.assertIn("games/da-quan/play/index.html", self.outputs)


if __name__ == "__main__":
    unittest.main()
