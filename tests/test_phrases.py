"""Exercise short, synthetic minimal pairs against the browser's real rules."""

import json
from pathlib import Path
import shutil
import subprocess

import pytest


ROOT = Path(__file__).resolve().parents[1]
CASES = {
    "BACKGROUND": [
        "Resilience is defined as the ability to recover after stress.",
        "This question has long been neglected.",
        "Health literacy has attracted the interest of researchers.",
        "The evidence on language use remains limited.",
        "About 60% of commuters walk to work but the cause remains unclear.",
        "工作记忆是指短时间内保持和加工信息的能力。",
        "研究重点正在从阅读速度向理解深度转变。",
        "行为模式呈现出阶段性特征。",
        "跨地区的研究仍然较少。",
    ],
    "OBJECTIVE": [
        "Our paper, therefore, attempts to test a broader hypothesis.",
        "This study, conducted across three districts, aims to identify local trends.",
        "Our paper (a follow-up to the survey) seeks to address this gap.",
        "This study has tried to empirically analyze changes in rainfall.",
        "The present study focuses on sleep and memory.",
        "Experiment 2 tested whether readers remembered the font.",
        "本研究以大学生为研究对象，分析睡眠质量对记忆的影响。",
        "为更准确地识别图像中的物体，我们提出一种新方法。",
    ],
    "METHODS": [
        "Forty volunteers participated in two sessions.",
        "Eligible studies were selected independently.",
        "Data collected from three cities formed the sample.",
        "The narratives were structurally analyzed.",
        "The outcome was measured at 10 weeks.",
        "The response time was measured using a timer.",
        "实验二采用双任务范式。",
        "采用实验法考察不同照明条件。",
        "使用中文版量表进行测评。",
        "共涉及350名参与者。",
        "所有人完成了记忆任务。",
    ],
    "RESULTS": [
        "None of our estimators improved prediction using linear regression.",
        "The response time was substantially reduced.",
        "Pressure decreased steadily by approximately 15 mmHg.",
        "The total value was 0.63.",
        "Mean latency was 232 ms.",
        "The delay was measured as 12.3 seconds.",
        "The findings of this study indicate a positive association.",
        "Studies 1 and 2 showed consistent effects.",
        "The first group improved more significantly than the second.",
        "Stress partially mediated the association between fatigue and attention.",
        "School attendance was positively correlated with test performance.",
        "Effects on memory were observed in both groups.",
        "The group improved significantly using logistic regression.",
        "50% of participants reported dizziness.",
        "Accuracy was 87% versus 72% in the earlier version.",
        "实验1与实验2发现，标记促进了回忆。",
        "未观察到明显的顺序效应。",
        "工作负荷对成绩具有显著的负向影响。",
        "提示对速度的正向影响不显著。",
        "信心在练习和表现之间发挥部分中介作用。",
        "回归分析显示，反馈与速度有关。",
        "反应时为350 ms。",
        "总值为87.5。",
        "提示组比对照组快了12毫秒。",
    ],
    "CONCLUSIONS": [
        "Our findings hold important implications for future policy.",
        "The revised procedure holds promise for clinical use.",
        "These interventions are candidates for implementation.",
        "Our results may offer insights into early learning.",
        "这些研究的结果表明，练习有助于保持技能。",
        "作者认为，反馈对学习具有促进作用。",
        "该方法在独立数据集上取得了较好的效果。",
    ],
    "UNASSIGNED": [
        "The number of participants was 58.",
        "Experiment 3.",
        "Some data from a different source.",
        "75% of the audience.",
        "This mechanism is well understood.",
        "表格分为两部分。",
        "实验1与实验2。",
        "我们于2018年到访。",
        "本段包含两个百分比和一个数字。",
    ],
}


@pytest.fixture(scope="module")
def results():
    node = shutil.which("node")
    if not node:
        pytest.skip("需要 Node.js 测试中英文组合线索")
    script = """
        import {readFileSync} from 'node:fs';
        import {analyze} from './docs/recognize.js';
        import {modes} from './docs/modes.js';
        const runs = {};
        for (const [key, {text, mode = "abstract"}] of Object.entries(JSON.parse(readFileSync(0)))) {
            runs[key] = analyze(text, {mode, context: false}, modes[mode].categories).sections;
        }
        process.stdout.write(JSON.stringify(runs));
    """
    trials = {text: {"text": text} for texts in CASES.values() for text in texts}
    trials.update({
        "opening": {"text": "Eye movements may offer insights into reading. We measured recall."},
        "paper": {"mode": "paper", "text": "注意是指对信息的选择。\n\n所有人完成了练习。\n\n"
                  "平均反应时间为350 ms。\n\n该方法在应用中取得了较好的效果。"},
        "paragraph": {"mode": "paragraph", "text": "Recall is defined as free retrieval. "
                      "Stress partially mediated the effect of sleep on recall."},
    })
    completed = subprocess.run(
        [node, "--input-type=module", "-e", script], cwd=ROOT, input=json.dumps(trials),
        capture_output=True, encoding="utf-8", timeout=30,
    )
    assert completed.returncode == 0, completed.stderr
    return json.loads(completed.stdout)


@pytest.mark.parametrize(("text", "category"), [
    (text, category) for category, texts in CASES.items() for text in texts
])
def test_phrases(results, text, category):
    section, = results[text]
    assert section["category"] == category
    assert section["basis"] == ("unassigned" if category == "UNASSIGNED" else "heuristic")
    if category != "UNASSIGNED":
        assert section["candidates"][0]["signals"]


def test_cues_reused_across_modes(results):
    assert [s["category"] for s in results["opening"]] == ["BACKGROUND", "METHODS"]
    assert [s["category"] for s in results["paper"]] == [
        "INTRODUCTION", "METHODS", "RESULTS", "CONCLUSIONS",
    ]
    assert [s["category"] for s in results["paragraph"]] == ["TOPIC", "EVIDENCE"]


def test_only_one_score_for_overlapping_evidence(results):
    for text in ["Studies 1 and 2 showed consistent effects.", "实验二采用双任务范式。"]:
        section, = results[text]
        best = section["candidates"][0]
        assert best["score"] == 5 and len(best["signals"]) == 1
