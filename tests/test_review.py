"""Exercise the browser's local review rules without a web server."""

import json
from pathlib import Path
import shutil
import subprocess

import pytest

from src.parse import CATEGORIES, parse_text


ROOT = Path(__file__).resolve().parents[1]
NAMES = {
    **{key: info.name for key, info in CATEGORIES.items()},
    "ABSTRACT": "摘要", "INTRODUCTION": "引言", "DISCUSSION": "讨论",
    "TOPIC": "主题句", "CLAIM": "论点", "EVIDENCE": "证据",
    "EXPLANATION": "解释", "TRANSITION": "过渡", "SUMMARY": "总结", "OTHER": "其他",
}


@pytest.fixture(scope="module")
def run():
    node = shutil.which("node")
    if not node:
        pytest.skip("需要 Node.js 才能检查浏览器结构审核")
    harness = """
        import {readFileSync} from 'node:fs';
        const code = readFileSync('docs/review.js').toString('base64');
        const {summarize, review} = await import('data:text/javascript;base64,' + code);
        const {mode, sections, categories, targets, countUnit} = JSON.parse(readFileSync(0, 'utf8'));
        sections.forEach(Object.freeze);
        Object.freeze(sections);
        const summary = summarize(sections);
        const notes = review(mode, sections, categories, targets, countUnit);
        process.stdout.write(JSON.stringify({summary, notes}));
    """

    def evaluate(sections, mode="abstract", count_unit=None, **targets):
        data = {
            "mode": mode,
            "sections": sections,
            "categories": {key: {"name": name} for key, name in NAMES.items()},
            "targets": targets,
        }
        if count_unit is not None:
            data["countUnit"] = count_unit
        completed = subprocess.run(
            [node, "--input-type=module", "-e", harness],
            cwd=ROOT, input=json.dumps(data), capture_output=True, encoding="utf-8", timeout=15,
        )
        assert completed.returncode == 0, completed.stderr
        result = json.loads(completed.stdout)
        for note in result["notes"]:
            assert note["kind"] in {"check", "tip"}
            assert note["title"] and note["message"]
            assert note["indices"] == sorted(set(note["indices"]))
            assert all(1 <= index <= len(sections) for index in note["indices"])
        return result["summary"], result["notes"]

    return evaluate


def units(*keys):
    return [{"index": i, "category": key, "words": 1} for i, key in enumerate(keys, 1)]


def test_empty_and_unassigned_do_not_trigger_missing_category_lists(run):
    assert run([]) == ([], [])
    _, notes = run(units("UNASSIGNED", "UNASSIGNED"), "paper", METHODS={"min": 15})
    note, = notes
    assert note["indices"] == [1, 2]
    assert "手动标注" in note["message"]


def test_group_by_current_annotation_and_ignore_original_prose(run):
    sections = parse_text("RESULTS: Two words.\nAIM: One.\nLIMITS: Four more words here.")["sections"]
    _, notes = run(sections)
    assert notes[0]["indices"] == [3]
    sections[-1]["category"] = "RESULTS"
    summary, notes = run(sections)
    assert summary == [
        {"category": "RESULTS", "indices": [1, 3], "words": 6, "share": 6 / 7},
        {"category": "OBJECTIVE", "indices": [2], "words": 1, "share": 1 / 7},
    ]
    assert not any("未分类" in n["title"] for n in notes)
    assert any("分散" in n["title"] and n["indices"] == [1, 3] for n in notes)
    assert any("顺序" in n["title"] and n["indices"] == [1, 2] for n in notes)
    assert run([{**s, "text": "Different.", "label": None} for s in sections]) == (summary, notes)


@pytest.mark.parametrize(("mode", "keys", "pair", "unit"), [
    ("abstract", ["OBJECTIVE", "METHODS", "RESULTS", "CONCLUSIONS"], [3, 4], "段"),
    ("paper", ["INTRODUCTION", "METHODS", "RESULTS", "DISCUSSION"], [3, 4], "部分"),
    ("paragraph", ["TOPIC", "CLAIM", "EVIDENCE", "EXPLANATION"], [2, 3], "句"),
])
def test_standard_structure_has_an_actionable_pair_without_a_score(run, mode, keys, pair, unit):
    _, notes = run(units(*keys), mode)
    tip, = notes
    assert tip["kind"] == "tip"
    assert tip["indices"] == pair
    assert unit in tip["message"] and "？" in tip["message"]


def test_adjacent_repetitions_and_missing_labels_are_grouped(run):
    _, notes = run(units("CLAIM", "CLAIM", "CLAIM"), "paragraph")
    missing, repeated = notes
    assert "未单独标出" in missing["message"] and missing["indices"] == []
    assert "连续" in repeated["title"] and repeated["indices"] == [1, 2, 3]


@pytest.mark.parametrize(("mode", "role"), [("abstract", "METHODS"), ("paragraph", "EVIDENCE")])
def test_adjacent_inferred_units_form_one_run_but_keep_all_positions(run, mode, role):
    sections = units(role, role, role)
    for section, sentence in zip(sections, [1, 1, 2]):
        section.update(sentence=sentence, paragraph=1, confidence="高", basis="heuristic")
    sections[1].update(basis="context", confidence="中", context={"indices": [1, 3], "reason": "私有正文"})
    summary, notes = run(sections, mode, **{role: {"max": 75}})
    assert summary == [{"category": role, "words": 3, "share": 1, "indices": [1, 2, 3]}]
    assert not any("出现" in n["title"] for n in notes)
    assert notes[0]["indices"] == [2] and "上下文" in notes[0]["title"]
    assert notes[1]["indices"] == [1, 2, 3] and "高于目标" in notes[1]["title"]
    assert "私有正文" not in str(notes)

    # Confirming an item keeps its category but should clear the context reminder.
    sections[1]["basis"] = "manual"
    _, confirmed = run(sections, mode)
    assert not any("上下文" in n["title"] or "出现" in n["title"] for n in confirmed)
    sections[1]["category"] = "OTHER"
    _, changed = run(sections, mode)
    assert any("分散" in n["title"] and n["indices"] == [1, 3] for n in changed)


def test_review_does_not_join_separate_paragraphs_or_explicit_labels(run):
    a, b, c = units("METHODS", "METHODS", "METHODS")
    a.update(basis="heuristic", sentence=1, paragraph=1)
    b.update(basis="context", confidence="中", sentence=2, paragraph=1)
    c.update(basis="heuristic", sentence=3, paragraph=2)
    for end in [c, {**c, "paragraph": 1, "basis": "Label", "label": "方法"}]:
        _, notes = run([a, b, end])
        repeated, = [n for n in notes if "连续" in n["title"]]
        assert repeated["indices"] == [1, 3]
        assert "2 次" in repeated["message"]


def test_conflict_context_and_weak_cues_prompt_once_until_manually_resolved(run):
    a, b, c = units("UNASSIGNED", "METHODS", "RESULTS")
    a.update(reason="conflict", basis="unassigned", text="私有正文")
    b.update(basis="heuristic", confidence="低", candidates=["私有正文"])
    c.update(basis="context", confidence="低", context={"indices": [2], "reason": "私有正文"})
    _, notes = run([a, b, c])
    assert "冲突" in notes[0]["message"] and notes[0]["indices"] == [1]
    assert "低置信度" in notes[1]["title"] and notes[1]["indices"] == [2]
    assert "上下文推断" in notes[2]["title"] and notes[2]["indices"] == [3]
    assert "低置信度" in notes[2]["message"]
    assert "私有正文" not in str(notes)
    a["category"] = "OBJECTIVE"
    for section in [a, b, c]:
        section["basis"] = "manual"
    _, confirmed = run([a, b, c])
    for prompt in ["未分类", "上下文推断", "低置信度", "冲突"]:
        assert prompt not in str(confirmed)


def test_short_comparison_example_still_has_a_locatable_suggestion(run):
    sample = (ROOT / "examples" / "comparison.txt").read_text(encoding="utf-8")
    _, notes = run(parse_text(sample)["sections"])
    assert any(n["kind"] == "tip" and n["indices"] == [1, 2] for n in notes)


def test_target_precision_applies_to_aggregate_before_display_rounding(run):
    _, notes = run(
        units("METHODS", "RESULTS", "METHODS"), METHODS={"min": 66.7, "max": None},
        RESULTS={"min": None, "max": 33.3}, OBJECTIVE={"min": 5},
    )
    low, high, absent = notes[:3]
    assert low["indices"] == [1, 3] and "低于" in low["title"] and "66.7%" in low["message"]
    assert high["indices"] == [2] and "高于" in high["title"] and "33.3%" in high["message"]
    assert absent["indices"] == [] and "未标出" in absent["message"]
    assert sum("目的" in n["message"] for n in notes) == 1


@pytest.mark.parametrize(("mode", "role", "label"), [
    ("abstract", "METHODS", "方法"),
    ("paper", "METHODS", "方法"),
    ("paragraph", "EVIDENCE", "证据"),
])
def test_target_feedback_uses_draft_unit_without_reading_prose(run, mode, role, label):
    sections = units(role, "OTHER", role)
    for section, size in zip(sections, [2, 9, 4]):
        section.update(words=size, text="不公开的中文正文", label="自定义标签")
    targets = {role: {"min": 45}}
    summary, notes = run(sections, mode, count_unit="字", **targets)
    assert summary[0]["share"] == 0.4
    assert notes[0]["indices"] == [1, 3]
    assert f"共 15 字，其中{label}占 6 字（40%）" in notes[0]["message"]
    assert all("不公开" not in n["message"] and "自定义标签" not in n["message"] for n in notes)
    default = run(sections, mode, **targets)
    assert default == run(sections, mode, count_unit="词", **targets)
    assert default[0] == summary
    assert f"共 15 词，其中{label}占 6 词（40%）" in default[1][0]["message"]


def test_target_limits_inclusive_and_invalid_ranges_ignored(run):
    sections = parse_text("METHODS: " + "a " * 29 + "\nRESULTS: " + "b " * 71)["sections"]
    baseline = run(sections)
    assert run(
        sections, METHODS={"min": 29, "max": 29}, RESULTS={"min": 71, "max": 71},
        OBJECTIVE={"min": 0, "max": 0}, BACKGROUND={"min": None, "max": None},
    ) == baseline
    assert run(
        sections, METHODS={"min": 40, "max": 25}, RESULTS={"min": 120},
        UNKNOWN={"min": 15}, OBJECTIVE={"max": -1},
    ) == baseline
