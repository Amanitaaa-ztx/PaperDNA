"""Check Chinese language cues through the same entry point as the reader."""

import json
from pathlib import Path
import shutil
import subprocess

import pytest


ROOT = Path(__file__).resolve().parents[1]
SAMPLES = {
    "abstract": (
        "图像提示对记忆的影响尚不明确。本研究旨在评估提示对图像记忆的影响。"
        "我们将120名学生随机分为两组。结果显示，提示组的正确率提高了12%。"
        "研究结果表明，适当的提示有助于改善记忆。",
        "BACKGROUND OBJECTIVE METHODS RESULTS CONCLUSIONS",
    ),
    "paper": (
        "已有研究发现，反馈会影响学习效果。\n\n本研究采用问卷调查法收集数据。\n\n"
        "结果显示，提示组的正确率提高了12%。\n\n这一差异可能是由于两组的注意力分配不同。"
        "\n\n综上所述，提示有助于改善记忆。",
        "INTRODUCTION METHODS RESULTS DISCUSSION CONCLUSIONS",
    ),
    "paragraph": (
        "本段主要讨论反馈的作用。我们认为，及时反馈能帮助学生发现错误。"
        "例如，提示组的纠错率提高了15%。这说明提示能引导学生重新检查答案。"
        "总之，及时反馈有助于纠错。",
        "TOPIC CLAIM EVIDENCE EXPLANATION SUMMARY",
    ),
}

TRIALS = {
    "abstract": [
        ("已有研究发现，睡眠影响记忆。", "BACKGROUND"),
        ("研究表明，练习有利于记忆。", "BACKGROUND"),
        ("该机制仍存在争议。", "BACKGROUND"),
        ("目前尚缺乏高质量的证据。", "BACKGROUND"),
        ("本研究的主要目的是比较两种方案。", "OBJECTIVE"),
        ("探讨睡眠与认知能力的关系。", "OBJECTIVE"),
        ("我们比较了两套方案。", "METHODS"),
        ("我们将120名学生分为两组。", "METHODS"),
        ("将患者按年龄分成三组。", "METHODS"),
        ("回顾性分析120例患者的临床资料。", "METHODS"),
        ("采用多因素 Logistic 回归分析相关因素。", "METHODS"),
        ("以 P < 0.05 为差异有统计学意义。", "METHODS"),
        ("将P＜0.05视为差异具有统计学意义。", "METHODS"),
        ("本研究发现，两组的表现不同。", "RESULTS"),
        ("本研究结果显示，练习次数与记忆存在关联。", "RESULTS"),
        ("研究结果显示，两组表现相似。", "RESULTS"),
        ("结果表明，干预组表现更好。", "RESULTS"),
        ("两组间未见显著差异。", "RESULTS"),
        ("两组差异无统计学意义（P＞0.05）。", "RESULTS"),
        ("总体正确率为92%。", "RESULTS"),
        ("识别率由72.5%升至85.2%。", "RESULTS"),
        ("准确率提升了 12 个百分点。", "RESULTS"),
        ("得分差为1.2（95%置信区间0.5至1.9）。", "RESULTS"),
        ("受试者的睡眠时长与表现呈显著正相关。", "RESULTS"),
        ("这一结果提示，单次练习的作用有限。", "CONCLUSIONS"),
        ("未来研究应扩大样本量。", "CONCLUSIONS"),
        ("干预可显著降低成本。", "CONCLUSIONS"),
        ("这里有120名学生。", "UNASSIGNED"),
        ("本报告分为两部分。", "UNASSIGNED"),
        ("文章包括方法、结果与讨论。", "UNASSIGNED"),
    ],
    "paper": [
        ("多项研究指出，注意力会影响学习。", "INTRODUCTION"),
        ("本文旨在考察练习的作用。", "INTRODUCTION"),
        ("数据来自三所学校。", "METHODS"),
        ("对照组的平均得分显著低于实验组。", "RESULTS"),
        ("这一发现与既往研究结果一致。", "DISCUSSION"),
        ("本研究仍存在一定的局限性。", "DISCUSSION"),
        ("这可能与练习时间有关。", "DISCUSSION"),
        ("综上所述，应重视任务难度。", "CONCLUSIONS"),
        ("研究进展与展望。", "UNASSIGNED"),
    ],
    "paragraph": [
        ("一个关键问题是如何选择样本。", "TOPIC"),
        ("睡眠在学习中发挥着重要作用。", "TOPIC"),
        ("笔者主张增加实践环节。", "CLAIM"),
        ("及时反馈有助于提高学习效率。", "CLAIM"),
        ("张三等（2021）指出，错误提示能改变选择。", "EVIDENCE"),
        ("文献[3，5–7]指出，读者会主动回看。", "EVIDENCE"),
        ("如图 2 所示，曲线趋于平缓。", "EVIDENCE"),
        ("然而，提示组的正确率提高了20%。", "EVIDENCE"),
        ("这可能是因为学生重新阅读了题目。", "EXPLANATION"),
        ("换句话说，时间限制改变了策略。", "EXPLANATION"),
        ("接下来，我们将讨论时间因素。", "TRANSITION"),
        ("然而，情况仍然复杂。", "TRANSITION"),
        ("综上，练习有助于提高效率。", "SUMMARY"),
        ("没有英文线索 [12]。", "UNASSIGNED"),
        ("只有 MRI 字样 [12]。", "UNASSIGNED"),
        ("讨论时间是周五下午。", "UNASSIGNED"),
    ],
}

CASES = {
    **{mode: {"text": text, "mode": mode} for mode, (text, _) in SAMPLES.items()},
    **{text: {"text": text, "mode": mode} for mode, rows in TRIALS.items() for text, _ in rows},
    "conflict": {"text": "本研究旨在评估效果，并招募了120名志愿者。"},
    "ranges": {"text": "🧬本研\r\n  究旨 在评估 MRI 的效果。我们招募了 32 名学生。"},
    "labels": {"text": "本研究旨在比较两组。学生得分提高了10%。", "split": "labels"},
    "mixed": {"text": "RESULTS: 我们招募了100名学生。\nLIMITATIONS: 得分提高了15%。"},
}


@pytest.fixture(scope="module")
def results():
    node = shutil.which("node")
    if not node:
        pytest.skip("需要 Node.js 测试网页中文语言特征识别")
    script = """
        import {readFileSync} from 'node:fs';
        import {modes} from './docs/modes.js';
        import {analyze} from './docs/recognize.js';
        const results = {};
        for (const [key, {text, mode = "abstract", split}] of Object.entries(JSON.parse(readFileSync(0)))) {
            results[key] = analyze(text, {mode, split}, modes[mode].categories).sections;
        }
        process.stdout.write(JSON.stringify(results));
    """
    completed = subprocess.run(
        [node, "--input-type=module", "-e", script], input=json.dumps(CASES),
        cwd=ROOT, capture_output=True, encoding="utf-8", timeout=20,
    )
    assert completed.returncode == 0, completed.stderr
    return json.loads(completed.stdout)


@pytest.mark.parametrize("mode", SAMPLES)
def test_chinese_samples(results, mode):
    items = results[mode]
    assert [s["category"] for s in items] == SAMPLES[mode][1].split()
    assert all(s["confidence"] == "高" for s in items)
    assert all(s["basis"] == "heuristic" and s["label"] is None for s in items)


@pytest.mark.parametrize(("text", "expected"), [row for rows in TRIALS.values() for row in rows])
def test_chinese_cues(results, text, expected):
    section, = results[text]
    assert section["category"] == expected
    if expected == "UNASSIGNED":
        assert section["reason"] == "weak" and section["confidence"] is None
    else:
        assert section["basis"] == "heuristic" and section["candidates"][0]["signals"]


def test_no_double_counting_prior_work_and_no_forced_choice(results):
    prior, = results["已有研究发现，睡眠影响记忆。"]
    assert len(prior["candidates"][0]["signals"]) == 1
    conflict, = results["conflict"]
    assert conflict["category"] == "UNASSIGNED" and conflict["reason"] == "conflict"
    assert {item["category"] for item in conflict["candidates"]} == {"OBJECTIVE", "METHODS"}


def test_explicit_labels_and_disabled_inference_take_precedence(results):
    only, = results["labels"]
    assert only["category"] == "UNASSIGNED" and "candidates" not in only
    known, unknown = results["mixed"]
    assert known["category"] == "RESULTS" and known["basis"] == "Label"
    assert unknown["category"] == "UNASSIGNED" and unknown["label"] == "LIMITATIONS"
    assert "candidates" not in known and "candidates" not in unknown


def test_quoted_chinese_cues_retain_original_offsets(results):
    first, second = results["ranges"]
    assert first["candidates"][0]["signals"][0]["quote"] == "本研\r\n  究旨 在"
    assert second["category"] == "METHODS"
    for items in results.values():
        for item in items:
            body = item["text"].encode("utf-16-le")
            for candidate in item.get("candidates", []):
                for cue in candidate["signals"]:
                    quote = cue["quote"].encode("utf-16-le")
                    assert quote and cue["reason"] and body.startswith(quote, 2 * cue["at"])
