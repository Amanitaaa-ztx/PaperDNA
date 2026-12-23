import json
from pathlib import Path

import pytest

from src.metrics import category_counts, spans
from src.parse import parse_text, parse_xml


ROOT = Path(__file__).resolve().parents[1]


def sample(name):
    return (ROOT / "examples" / name).read_text(encoding="utf-8")


def test_feedback_matches_contract_and_xml():
    contract = (ROOT / "SPEC.md").read_text(encoding="utf-8").split("```json\n")[1]
    expected = json.loads(contract.split("```")[0])
    title = "Feedback in image reading"
    text = parse_text(sample("feedback.txt"), title=title, source="sample_text")
    xml = parse_xml(sample("feedback.xml"), title=title)
    assert text == expected
    expected["source"] = "sample_xml"
    for section in expected["sections"]:
        section["basis"] = "NlmCategory"
    assert xml == expected
    for result in (text, xml):
        assert result["word_count"] == 20
        assert [s["words"] for s in result["sections"]] == [6, 6, 4, 4]
        assert spans(result) == [
            (1, .30, 0, 300), (2, .30, 300, 600),
            (3, .20, 600, 800), (4, .20, 800, 1000),
        ]


def test_comparison():
    result = parse_text(sample("comparison.txt"))
    assert result["word_count"] == 10
    assert category_counts(result) == {"METHODS": 4, "RESULTS": 6}
    assert spans(result) == [(1, .4, 0, 400), (2, .6, 400, 1000)]


def test_unlabeled():
    result = parse_text(sample("unlabeled.txt"))
    assert result["warnings"]
    assert result["sections"] == [dict(
        index=1, label=None, category="UNASSIGNED", basis="unassigned",
        text=sample("unlabeled.txt").strip(), words=20,
    )]
    assert spans(result) == [(1, 1, 0, 1000)]


def test_repeated_labels_keep_identity_and_unrounded_boundaries():
    result = parse_text(
        "METHODS: We read abstracts.\nRESULTS: Four papers matched.\n"
        "METHODS: We checked labels."
    )
    assert [s["index"] for s in result["sections"]] == [1, 2, 3]
    assert result["sections"][2]["text"] == "We checked labels."
    assert category_counts(result) == {"METHODS": 6, "RESULTS": 3}
    a, b, c = spans(result)
    assert a.start == 0
    assert a.end == b.start == 1000 / 3
    assert b.end == c.start == 2000 / 3
    assert c.end == 1000
    assert sum(s.share for s in (a, b, c)) == pytest.approx(1)
