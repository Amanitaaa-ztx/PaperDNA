"""Exercise browser-only chapter and sentence parsing through Node.js."""

import json
from pathlib import Path
import shutil
import subprocess

import pytest


ROOT = Path(__file__).resolve().parents[1]
# Deliberately non-standard keys ensure the module uses its supplied mappings.
CATEGORIES = {
    "OPEN": {"aliases": ["Introduction"]},
    "DESIGN": {"aliases": ["Methods", "Materials and Methods"]},
    "RESULTS": {"aliases": ["Findings"]},
    "TOPIC": {"aliases": ["Lead"]},
    "EVIDENCE": {"aliases": ["Support"]},
    "UNASSIGNED": {"aliases": []},
}


@pytest.fixture(scope="module")
def parse():
    node = shutil.which("node")
    if not node:
        pytest.skip("需要 Node.js 测试全文和段落分区")
    harness = """
        import {readFileSync} from 'node:fs';
        const code = readFileSync('docs/units.js').toString('base64');
        const {parseUnits} = await import('data:text/javascript;base64,' + code);
        const {text, options, categories} = JSON.parse(readFileSync(0, 'utf8'));
        process.stdout.write(JSON.stringify(parseUnits(text, options, categories)));
    """

    def run(text, mode="paper", **options):
        data = {"text": text, "options": {"mode": mode, **options}, "categories": CATEGORIES}
        completed = subprocess.run(
            [node, "--input-type=module", "-e", harness],
            cwd=ROOT, input=json.dumps(data), capture_output=True, encoding="utf-8", timeout=15,
        )
        assert completed.returncode == 0, completed.stderr
        result = json.loads(completed.stdout)
        # JS textarea selection uses UTF-16 code units, not Python code points.
        raw = text.encode("utf-16-le")
        previous = total = 0
        for index, unit in enumerate(result["sections"], 1):
            assert unit["index"] == index
            start, end = unit["start"], unit["end"]
            assert previous <= start < end <= len(raw) // 2
            assert raw[start * 2:end * 2].decode("utf-16-le") == unit["text"]
            previous = end
            assert unit["words"] == len(unit["text"].split()) > 0
            total += unit["words"]
            assert unit["basis"] == (
                "unassigned" if unit["category"] == "UNASSIGNED" else "Label"
            )
        assert result["word_count"] == total
        return result

    return run


def items(result):
    return [(s["category"], s["label"], s["text"]) for s in result["sections"]]


def test_paper_real_offsets_aliases_numbering_and_repeated_sections(parse):
    result = parse(
        "\ufeff # 1. Introduction ##\r\n🧬 Motivation.\r\n\r\nPrior work.\r\n"
        "## 2.1 Materials  AND Methods： We tested A.\r\n"
        "2.2. Methods\nWe tested B.\n3 Results: We saw 3:1.",
        title="  A & B < C  ", source="sample_text",
    )
    assert result["title"] == "A & B < C"
    assert result["source"] == "sample_text"
    assert not result["warnings"]
    assert items(result) == [
        ("OPEN", "Introduction", "🧬 Motivation.\r\n\r\nPrior work."),
        ("DESIGN", "Materials  AND Methods", "We tested A."),
        ("DESIGN", "Methods", "We tested B."),
        ("RESULTS", "Results", "We saw 3:1."),
    ]


def test_unheaded_blocks_and_ordinary_sentences(parse):
    result = parse(
        "We discuss Methods: this is prose.\nResults were mixed.\n"
        "1. We measured 2.1 grams.\n\nSecond paragraph.\n"
        "Findings\nResults are reported here.\nNotes: keep this too."
    )
    assert result["title"] == "全文 A"
    assert not result["warnings"]
    assert items(result) == [
        ("UNASSIGNED", None, "We discuss Methods: this is prose.\nResults were mixed.\n"
         "1. We measured 2.1 grams."),
        ("UNASSIGNED", None, "Second paragraph."),
        ("RESULTS", "Findings", "Results are reported here.\nNotes: keep this too."),
    ]


def test_unknown_headings_do_not_inherit_previous_category(parse):
    result = parse(
        "METHODS: One.\n### Additional work\nTwo.\n"
        "LIMITATIONS： Three.\n4. Follow-up\nFour.\nFUNDING\nFive."
    )
    assert items(result) == [
        ("DESIGN", "METHODS", "One."),
        ("UNASSIGNED", "Additional work", "Two."),
        ("UNASSIGNED", "LIMITATIONS", "Three."),
        ("UNASSIGNED", "Follow-up", "Four."),
        ("UNASSIGNED", "FUNDING", "Five."),
    ]
    assert not result["warnings"]


def test_sentence_abbreviations_decimals_and_quotation(parse):
    result = parse(
        "Dr. Xu et al. measured 3.14 mg, e.g. in Fig. 2. "
        "“The U.S. sample was smaller!” Why? The last\nsentence continues",
        "paragraph",
    )
    assert result["title"] == "段落 A"
    assert not result["warnings"]
    assert [s["text"] for s in result["sections"]] == [
        "Dr. Xu et al. measured 3.14 mg, e.g. in Fig. 2.",
        "“The U.S. sample was smaller!”", "Why?", "The last\nsentence continues",
    ]
    assert all(s["category"] == "UNASSIGNED" for s in result["sections"])


def test_explicit_sentence_labels_are_scoped_to_one_line(parse):
    result = parse(
        "Lead: First. Second.\nNo label here.\nOTHER: 🧬 中文。真的？！"
        "\r\nsupport： P < 0.05.\nEVIDENCE: ✅ 再试。", "paragraph",
    )
    assert items(result) == [
        ("TOPIC", "Lead", "First."), ("TOPIC", "Lead", "Second."),
        ("UNASSIGNED", None, "No label here."), ("UNASSIGNED", "OTHER", "🧬 中文。"),
        ("UNASSIGNED", "OTHER", "真的？！"), ("EVIDENCE", "support", "P < 0.05."),
        ("EVIDENCE", "EVIDENCE", "✅ 再试。"),
    ]


@pytest.mark.parametrize("mode", ["abstract", "paper", "paragraph"])
def test_manual_mode_keeps_each_nonempty_line_as_one_unit(parse, mode):
    result = parse(
        "  A. B.  \r\n\t\nMethods\nTOPIC: A. B.\x85<em>X</em>\u2002word\x1fend",
        mode, split="lines",
    )
    assert items(result) == [
        ("UNASSIGNED", None, "A. B."), ("UNASSIGNED", None, "Methods"),
        ("TOPIC", "TOPIC", "A. B."), ("UNASSIGNED", None, "<em>X</em>\u2002word\x1fend"),
    ]
    assert result["word_count"] == 8


@pytest.mark.parametrize("mode", ["paper", "paragraph"])
def test_no_phantom_sections(parse, mode):
    empty = parse(" \r\n\t\u2002", mode)
    assert empty["sections"] == [] and empty["warnings"]
    result = parse("TOPIC:\n\nEVIDENCE: Test.\nRESULTS:", mode)
    assert len(result["warnings"]) == 2
    assert items(result) == [("EVIDENCE", "EVIDENCE", "Test.")]
