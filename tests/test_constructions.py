"""End-to-end role and boundary checks with synthetic prose only."""
import json
from pathlib import Path
import shutil
import subprocess

import pytest


ROOT = Path(__file__).resolve().parents[1]
CASES = [
    ("结果表明，速度提高了12%。", "RESULTS"),
    ("这些结果表明，准确率提高了15%。", "RESULTS"),
    ("结果表明，资源分配受到环境的调节。", "CONCLUSIONS"),
    ("结果揭示，分配模式是基于任务的。", "CONCLUSIONS"),
    ("实验组得分提高了12%，因此，该策略可以改善学习效果。", "RESULTS CONCLUSIONS"),
    ("为充分理解读者行为，利用问卷数据分析偏好。", "OBJECTIVE METHODS"),
    ("这些数据证明了方案的有效性。", "CONCLUSIONS"),
    ("Specifically, we investigate how students choose a task.", "OBJECTIVE"),
    ("We aimed to assess recall using a validated scale.", "OBJECTIVE METHODS"),
    ("A trial has been conducted to assess response accuracy.", "METHODS OBJECTIVE"),
    ("This review aims to describe resources that will be helpful for teachers.", "OBJECTIVE CONCLUSIONS"),
    ("These findings favour a different account of practice.", "CONCLUSIONS"),
    ("Future research can address sampling bias.", "CONCLUSIONS"),
    ("It is recommended to use a larger sample.", "CONCLUSIONS"),
    ("The peak values are observed in winter.", "RESULTS"),
    ("It has been suggested that attention is selective.", "BACKGROUND"),
    ("This method is more suitable for teachers.", "CONCLUSIONS"),
    ("We recruited 30 students. Little else. A note. We measured recall.",
     "METHODS UNASSIGNED UNASSIGNED METHODS"),
    ("We measured recall. Our study is limited to one group. We measured speed.",
     "METHODS UNASSIGNED METHODS"),
    ("Scores rose by 25%. This may have implications for readers. A final note.",
     "RESULTS CONCLUSIONS UNASSIGNED"),
    ("We recruited 30 students. This may have implications for readers. A final note.",
     "METHODS UNASSIGNED UNASSIGNED"),
]


@pytest.fixture(scope="module")
def runs():
    node = shutil.which("node")
    if not node:
        pytest.skip("Node.js required to run the reader")
    script = """
      import {analyze} from './docs/recognize.js';
      import {categories} from './docs/data.js';
      import {readFileSync} from 'node:fs';
      const run = (t, opts={}) => analyze(t, {mode:'abstract', ...opts}, categories).sections;
      const trials = JSON.parse(readFileSync(0)).map(t => run(t));
      const source = 'We investigate local changes using station reports.';
      const at = source.indexOf('using');
      const left = 'Unmarked text here ';
      const backwards = left + 'we recruited 50 students.';
      const marked = (text, cut) => run(text, {boundaries:new Map([[cut, true]])});
      console.log(JSON.stringify({trials, at, initial:run(source), adjusted:marked(source,at),
        backwards:marked(backwards,left.length), disabled:run(source,{split:'sentences'}),
        labelled:run('METHODS: ' + source), reset:run(source)}));
    """
    p = subprocess.run([node, "--input-type=module", "-e", script], cwd=ROOT,
                       input=json.dumps([s for s, _ in CASES]), capture_output=True,
                       encoding="utf-8", check=True, timeout=25)
    return json.loads(p.stdout)


@pytest.mark.parametrize("i", range(len(CASES)))
def test_roles_and_cues(runs, i):
    source, expected = CASES[i]
    sections = runs["trials"][i]
    assert [s["category"] for s in sections] == expected.split()
    for s in sections:
        assert source[s["start"]:s["end"]] == s["text"]
        if s["basis"] == "heuristic":
            for hit in s["candidates"][0]["signals"]:
                assert hit["reason"] and s["text"].startswith(hit["quote"], hit["at"])
    if "Scores rose by" in source:
        assert sections[1]["basis"] == "context"
        assert sections[1]["context"]["indices"] == [1]
        assert sections[1]["confidence"] == "低"


def test_manual_cut_blocks_both_directions_and_clears_only_applied_hint(runs):
    whole, = runs["initial"]
    assert whole["softBoundaries"][0]["at"] == runs["at"]
    assert not any(s.get("softBoundaries") for k in ("adjusted", "labelled", "disabled") for s in runs[k])
    assert sum(s["words"] for s in runs["adjusted"]) == whole["words"]
    assert runs["adjusted"][1]["category"] == runs["backwards"][0]["category"] == "UNASSIGNED"
    assert runs["reset"] == runs["initial"]
