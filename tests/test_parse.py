import pytest

from src.metrics import category_counts, count_words, spans
from src.parse import parse_text, parse_xml


@pytest.mark.parametrize("text", ["", "  \r\n\t", "Methods\nRESULTS: \n"])
def test_no_body(text):
    result = parse_text(text)
    assert result["word_count"] == 0
    assert result["sections"] == spans(result) == []
    assert category_counts(result) == {}
    assert result["warnings"]


@pytest.mark.parametrize(("labels", "category"), [
    (["BACKGROUND", "Introduction"], "BACKGROUND"),
    (["Objective", "OBJECTIVES", "Aim", "Purpose"], "OBJECTIVE"),
    (["Methods", "METHOD", "Materials  and\tMethods"], "METHODS"),
    (["RESULT", "results", "FINDINGS"], "RESULTS"),
    (["Conclusions", "conclusion"], "CONCLUSIONS"),
])
def test_known_headings_keep_raw_spelling(labels, category):
    for label in labels:
        result = parse_text(f"\ufeff  {label} ： Words here.")
        assert result["sections"] == [dict(
            index=1, label=label, category=category, basis="Label",
            text="Words here.", words=2,
        )]
        assert not result["warnings"]


def test_preamble_line_endings_and_inline_colons():
    result = parse_text(
        "Preamble.\rBackground\r\nLine one: RESULTS: still here.\r\n"
        "next line.\n\nMore.\nMETHODS: A ratio 3:1."
    )
    pre, background, methods = result["sections"]
    assert pre["label"] is None and pre["category"] == "UNASSIGNED"
    assert background["text"] == "Line one: RESULTS: still here.\nnext line.\n\nMore."
    assert methods["text"] == "A ratio 3:1."
    assert len(result["warnings"]) == 1


def test_unknown_uppercase_heading_has_limit_and_requires_colon():
    result = parse_text(
        "METHODS: First.\nLIMITATIONS: Time.\nONE TWO THREE FOUR FIVE： Short.\n"
        "ONE TWO THREE FOUR FIVE SIX: Long.\nNotes: Keep.\nOTHER"
    )
    assert [s["category"] for s in result["sections"]] == [
        "METHODS", "UNASSIGNED", "UNASSIGNED"
    ]
    assert result["sections"][1]["label"] == "LIMITATIONS"
    assert result["sections"][2]["text"] == (
        "Short.\nONE TWO THREE FOUR FIVE SIX: Long.\nNotes: Keep.\nOTHER"
    )
    assert "LIMITATIONS" in result["warnings"][0]
    assert len(result["warnings"]) == 2


def test_empty_sections_do_not_leave_gaps():
    result = parse_text("PURPOSE:\n\nMETHODS\nRead.\nResults:\nCONCLUSION: OK.\nAIM:")
    assert [(s["index"], s["label"]) for s in result["sections"]] == [
        (1, "METHODS"), (2, "CONCLUSION")
    ]
    assert len(result["warnings"]) == 3


def test_split_counts_whitespace_delimited_punctuation():
    assert count_words(" AI-assisted\t92%\n…  ") == 3
    result = parse_text("Result: A , B.", title="A & B < C")
    assert result["title"] == "A & B < C"
    assert result["word_count"] == 3
    assert result["source"] == "paste"


@pytest.mark.parametrize("nlm", ["UNASSIGNED", "OTHER", "", "INTRODUCTION"])
def test_xml_only_standard_nlm_categories_take_priority(nlm):
    result = parse_xml(
        f'<Abstract><AbstractText Label="AIM" NlmCategory="{nlm}">'
        'To test.</AbstractText></Abstract>'
    )
    section, = result["sections"]
    assert (section["category"], section["basis"]) == ("OBJECTIVE", "Label")


def test_xml_conflict_inline_text_and_direct_children():
    result = parse_xml(
        '<Abstract><Wrapper><AbstractText>Ignore</AbstractText></Wrapper>'
        '<AbstractText Label="RESULTS" NlmCategory="METHODS">'
        'A <i>small <b>study</b></i> &amp; review.</AbstractText>'
        '<CopyrightInformation>Other text</CopyrightInformation></Abstract>'
    )
    assert result["sections"] == [dict(
        index=1, label="RESULTS", category="METHODS", basis="NlmCategory",
        text="A small study & review.", words=5,
    )]
    assert "冲突" in result["warnings"][0]


def test_xml_absent_attributes_unknown_label_and_empty_nodes():
    result = parse_xml(
        '<Abstract><AbstractText Label="AIM" /><AbstractText>Intro.</AbstractText>'
        '<AbstractText Label="OTHER">More.</AbstractText>'
        '<AbstractText NlmCategory="RESULTS">Done.</AbstractText></Abstract>'
    )
    assert [s["label"] for s in result["sections"]] == [None, "OTHER", None]
    assert category_counts(result) == {"UNASSIGNED": 2, "RESULTS": 1}
    assert len(result["warnings"]) == 3
    assert result["word_count"] == 3
    assert result["title"] == "摘要 A"


@pytest.mark.parametrize(("xml", "reason"), [
    ("<Abstract>", "格式错误"),
    ("<Article/>", "根元素"),
    ("<Abstract><Other/></Abstract>", "直接子元素"),
    ('<!DOCTYPE Abstract [<!ENTITY a "x">]><Abstract/>', "DOCTYPE"),
])
def test_invalid_xml(xml, reason):
    with pytest.raises(ValueError, match=reason):
        parse_xml(xml)
