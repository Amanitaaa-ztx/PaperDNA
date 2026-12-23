"""Check bilingual web segmentation, counting, spans and original text selection."""

import json
from pathlib import Path
import shutil
import subprocess

import pytest


ROOT = Path(__file__).resolve().parents[1]
CASES = {
    "mixed": {"text": "方法：纳入120名学生。\nRESULTS: Scores rose by 12%."},
    "english": {"text": "方法：We studied AI-assisted feedback.\n结果：Scores rose by 12%."},
    "terms": {"text": "方法：甲 𠮷，BERT、AI-assisted，12.5%！乙 ✨\r\nRESULTS: GPT-4，3.14。"},
    "wrapper": {"text": "\ufeff 摘 要： 目的：研究学习。方法：采用问卷调查。结果：得分提高。结论：可推广。"},
    "brackets": {"text": "【摘要】【目的】研究学习。[方法]采用问卷调查。［结果］得分提高。【结论】可推广。"},
    "spaces": {"text": "目的 研究学习。 方法 采用问卷调查。 结果 得分提高。 结论 可推广。"},
    "headers": {"text": "中文摘要\n目的\n研究学习。\n方法\n采用问卷调查。\n结 果\n得分提高。\n结论\n可推广。"},
    "partial": {"text": "本研究旨在评估反馈。结果显示，成绩提高了10%。\n方法：我们发现不同。\n"
                        "【局限性】提高了12%。\n结论：结论一。结论二。"},
    "lines": {"text": "目的：调查学习。补充说明。\n\n方法：审查文稿。", "split": "lines"},
    "sentences": {"text": "目的：调查学习。补充说明。\n\n方法：审查文稿。", "split": "sentences"},
    "labels": {"text": "研究结果表明，可能有效。总之，结论待核对。\n研究方法：记录情况。", "split": "labels"},
    "gap": {"text": "【目的】【方法】招募学生。【结果】  【结论】可推广。"},
    "empty": {"text": "摘要：\n【方法】\n结论："},
    "punctuation": {"text": "背景：。！？\n方法：采样。\n结果：，"},
    "repeated": {"text": "🧬本研究旨在比较方案。\r\n【方法】分析 3.5 次。 【结果】分析 3.5 次。"},
    "noheading": {"text": "结果显示：显著提高。为什么？“原因不明确！”实验未结束"},
    "paper": {"mode": "paper", "text": "摘要：简介。\n第一章 绪论\n介绍背景。\n\n继续介绍。\n"
                                     "二、材料与方法\n纸笔测试。\n## 3.1研究结果\n得分情况。\n"
                                     "（四）讨论\n解释差异。\n5结论\n主要发现。\n参考文献\n李某。"},
    "unknown": {"mode": "paper", "text": "1 引言\n简介。\n2.1 结果与讨论\n我们发现差异。\n"
                                       "第三章 额外说明\n随机分为两组。\n第四章 研究方法\n调查。"},
    "paragraph": {"mode": "paragraph", "text": "论点：及时反馈有效。论据：得分提高了3.5%。解释：得分反映了掌握情况。"
                                             "过渡：转到下一点。总结：效果明显。"},
    "chapter_lines": {"mode": "paper", "split": "lines", "text": "一、引言：介绍。\n二、研究方法：问卷。\n结论：有效。"},
    "plain": {"mode": "paper", "text": "120名学生参与实验\n共用两周。\n\n准确率提高了12.5%。"},
}


@pytest.fixture(scope="module")
def drafts():
    node = shutil.which("node")
    if not node:
        pytest.skip("需要 Node.js 测试中文计数与分区")
    script = """
        import {readFileSync} from 'node:fs';
        import {modes} from './docs/modes.js';
        import {analyze} from './docs/recognize.js';
        import {spans} from './docs/parser.js';
        const cases = JSON.parse(readFileSync(0));
        for (const [mode, profile] of Object.entries(modes)) {
            for (const [type, sample] of Object.entries(profile.zh)) {
                cases[mode + type] = {...sample, mode};
            }
        }
        const results = {};
        for (const [name, {text, mode = "abstract", split, title}] of Object.entries(cases)) {
            const draft = analyze(text, {mode, split, title}, modes[mode].categories);
            results[name] = {...draft, raw: text, spans: spans(draft)};
        }
        process.stdout.write(JSON.stringify(results));
    """
    run = subprocess.run(
        [node, "--input-type=module", "-e", script], input=json.dumps(CASES), cwd=ROOT,
        capture_output=True, encoding="utf-8", timeout=30,
    )
    assert run.returncode == 0, run.stderr
    return json.loads(run.stdout)


def roles(draft):
    return [s["category"] for s in draft["sections"]]


@pytest.mark.parametrize(("mode", "expected", "counts"), [
    ("abstract", "BACKGROUND OBJECTIVE METHODS RESULTS CONCLUSIONS", [14, 17, 13, 15, 18]),
    ("paper", "INTRODUCTION METHODS RESULTS DISCUSSION CONCLUSIONS", [15, 14, 15, 19, 13]),
    ("paragraph", "TOPIC CLAIM EVIDENCE EXPLANATION SUMMARY", [11, 17, 13, 16, 11]),
])
def test_corresponding_chinese_samples(drafts, mode, expected, counts):
    for suffix, basis in [("sample", "Label"), ("unlabelled", "heuristic")]:
        paper = drafts[mode + suffix]
        assert roles(paper) == expected.split()
        assert paper["countUnit"] == "字" and paper["word_count"] == sum(counts)
        assert [s["words"] for s in paper["sections"]] == counts
        assert all(s["basis"] == basis for s in paper["sections"])


@pytest.mark.parametrize("name", ["wrapper", "spaces", "brackets", "headers"])
def test_inline_and_standalone_headings(drafts, name):
    draft = drafts[name]
    assert roles(draft) == ["OBJECTIVE", "METHODS", "RESULTS", "CONCLUSIONS"]
    assert all(s["basis"] == "Label" for s in draft["sections"])
    assert [s["text"] for s in draft["sections"]] == [
        "研究学习。", "采用问卷调查。", "得分提高。", "可推广。"
    ]


def test_document_unit_depends_only_on_body_and_never_changes_midway(drafts):
    mixed = drafts["mixed"]
    assert mixed["countUnit"] == "字" and mixed["word_count"] == 10
    assert [s["end"] for s in mixed["spans"]] == [600, 1000]
    assert drafts["english"]["countUnit"] == "词" and drafts["english"]["word_count"] == 8
    assert [s["words"] for s in drafts["terms"]["sections"]] == [6, 2]


def test_labels_and_inference_do_not_override_each_other(drafts):
    items = drafts["partial"]["sections"]
    assert roles(drafts["partial"]) == ["OBJECTIVE", "RESULTS", "METHODS", "UNASSIGNED", "CONCLUSIONS"]
    assert [s["basis"] for s in items] == ["heuristic", "heuristic", "Label", "unassigned", "Label"]
    assert items[3]["label"] == "局限性" and items[4]["text"] == "结论一。结论二。"
    assert roles(drafts["lines"]) == ["OBJECTIVE", "METHODS"]
    assert roles(drafts["sentences"]) == ["OBJECTIVE", "OBJECTIVE", "METHODS"]
    assert roles(drafts["labels"]) == ["UNASSIGNED", "METHODS"]
    assert drafts["labels"]["countUnit"] == "字"
    assert "candidates" not in drafts["labels"]["sections"][0]


def test_chapters_and_argument_units(drafts):
    assert roles(drafts["paper"]) == [
        "ABSTRACT", "INTRODUCTION", "METHODS", "RESULTS", "DISCUSSION", "CONCLUSIONS", "OTHER"
    ]
    assert drafts["paper"]["sections"][1]["text"] == "介绍背景。\n\n继续介绍。"
    assert roles(drafts["unknown"]) == ["INTRODUCTION", "UNASSIGNED", "UNASSIGNED", "METHODS"]
    assert roles(drafts["chapter_lines"]) == ["INTRODUCTION", "METHODS", "CONCLUSIONS"]
    assert drafts["plain"]["sections"][0]["text"] == "120名学生参与实验\n共用两周。"
    assert roles(drafts["paragraph"]) == ["CLAIM", "EVIDENCE", "EXPLANATION", "TRANSITION", "SUMMARY"]
    assert [s["text"] for s in drafts["noheading"]["sections"]] == [
        "结果显示：显著提高。", "为什么？", "“原因不明确！”", "实验未结束"
    ]


def test_empty_ignored_and_duplicate_bodies_keep_their_own_offsets(drafts):
    assert not drafts["empty"]["sections"] and not drafts["empty"]["spans"]
    assert roles(drafts["gap"]) == ["METHODS", "CONCLUSIONS"]
    assert len(drafts["gap"]["warnings"]) == 2
    assert roles(drafts["punctuation"]) == ["METHODS"]
    first, second, third = drafts["repeated"]["sections"]
    assert first["label"] is None and second["text"] == third["text"] == "分析 3.5 次。"
    for draft in drafts.values():
        raw = draft["raw"].encode("utf-16-le")
        previous = total = edge = 0
        for i, (s, segment) in enumerate(zip(draft["sections"], draft["spans"], strict=True), 1):
            assert i == s["index"] == segment["index"]
            assert previous <= s["start"] < s["end"] and s["words"] > 0
            assert raw[2*s["start"]:2*s["end"]].decode("utf-16-le") == s["text"]
            assert segment["start"] == edge < segment["end"]
            previous, edge = s["end"], segment["end"]
            total += s["words"]
        assert draft["word_count"] == total
        assert edge == (1000 if total else 0)
