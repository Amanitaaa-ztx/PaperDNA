"""Exercise automatic splitting and neighbouring evidence in the published ES modules."""
import json
from pathlib import Path
import shutil
import subprocess

import pytest


ROOT = Path(__file__).resolve().parents[1]
GAP = "我们将120名学生随机分为两组。这两组均在上午到场。成绩提高了12%。"
CASES = {
    "gap": [GAP],
    "same": [GAP.replace("成绩提高了12%。", "我们招募了120名学生。")],
    "lines": [GAP, "lines"],
    "sentences": [GAP, "sentences"],
    "labels": [GAP, "labels"],
    "empty": ["Some material. No more details."],
    "barrier": ["我们招募了120名志愿者。\n此外，甲组也在场。"],
    "break": ["我们招募了120名学生。\n\n另外，甲组也在场。"],
    "conflict": ["We recruited 30 students. We aimed to assess its effect and we recruited 120 students. We measured recall."],
    "shift": ["We recruited 30 students. However, no more details. We measured recall."],
    "tail": ["We recruited 30 students. Moreover, a note. Furthermore, another note. Moreover, additional details."],
    "unknown": ["LIMITATIONS: We recruited 120 participants. Scores increased by 40%."],
    "units": ["We aimed to estimate distance. The value on file is 23 km. Scores rose by 4%."],
    "direct": ["我们采用问卷调查法，结果显示两组存在显著差异。"],
    "colon": ["我们采用问卷调查法：结果显示两组存在显著差异。"],
    "phrase": ["To assess recall, we recruited 50 students. Scores improved by 20%, whereas another group showed little change."],
    "reverse": ["其中有120名学生，采用问卷调查法收集数据。"],
    "multi": ["本研究旨在评估反馈，我们将120名学生随机分为两组。结果显示，成绩提高了12%。"],
}


@pytest.fixture(scope="module")
def data():
    node = shutil.which("node")
    if not node:
        pytest.skip("Node.js required for browser logic")
    script = """
      import {readFileSync} from 'node:fs';
      import {analyze, annotateSections} from './docs/recognize.js';
      import {modes} from './docs/modes.js';
      import {canMerge,splitPoint} from './docs/boundaries.js';
      const cases = JSON.parse(readFileSync(0));
      const parse = (t, opts={}) => analyze(t, {mode:'abstract',...opts}, modes.abstract.categories);
      const results = {};
      for (const [key,[t,split]] of Object.entries(cases)) {
        results[key] = parse(t,{split}).sections;
      }
      const {sections} = parse(cases.gap[0],{context:false});
      const manual = category => new Map([[1,{...sections[0],category}]]);
      results.changed = annotateSections(sections, manual('RESULTS'));
      results.cleared = annotateSections(sections, manual('UNASSIGNED'));
      results.reset = annotateSections(sections);
      const source = cases.direct[0], a = parse(source);
      const offset = a.sections[1].start;
      const b = parse(source,{boundaries:new Map([[offset,false]])});
      const c = parse(source,{boundaries:new Map([[offset,true]])});
      const en = parse("Gains improved by 20%.").sections[0];
      const mixed = parse("调查DNA样本。").sections[0];
      results.boundary = [
        canMerge(...a.sections),canMerge(...results.barrier),
        a.word_count,b.word_count,c.word_count,b.sections.length,c.sections.length,
        splitPoint(b.sections[0],offset,'字')===offset,
        splitPoint(en,1,'词'),splitPoint(en,5,'词'),splitPoint(mixed,3,'字')
      ];
      console.log(JSON.stringify(results));
    """
    p = subprocess.run([node, "--input-type=module", "-e", script], cwd=ROOT,
                       input=json.dumps(CASES), capture_output=True, encoding="utf-8", timeout=20)
    assert p.returncode == 0, p.stderr
    return json.loads(p.stdout)


def test_context_with_two_sides_and_reversible_corrections(data):
    assert data["gap"][1]["context"]["indices"] == [1]
    assert data["gap"][1]["confidence"] == "低"
    assert data["same"][1]["context"]["indices"] == [1, 3]
    assert data["same"][1]["confidence"] == "中"
    assert data["changed"][0]["basis"] == "manual"
    assert data["changed"][1]["category"] == "RESULTS"
    assert data["cleared"][1]["category"] == "UNASSIGNED"
    assert data["reset"] == data["gap"]


@pytest.mark.parametrize("case", ["barrier", "break", "empty", "conflict", "shift", "unknown", "units"])
def test_no_inheritance_across_scope_or_conflicts(data, case):
    assert all(s["basis"] != "context" for s in data[case])
    if case == "conflict":
        assert data[case][1]["reason"] == "conflict"


def test_distances_are_measured_from_direct_predictions(data):
    assert [s["basis"] for s in data["tail"]] == ["heuristic", "context", "context", "unassigned"]
    assert data["tail"][2]["context"]["indices"] == [1]
    assert data["reverse"][0]["context"]["indices"] == [2]
    assert data["reverse"][0]["category"] == "METHODS"


def test_manual_split_merge_count_and_scope(data):
    allowed, cross, a, b, c, *rest = data["boundary"]
    assert allowed and not cross and a == b == c
    assert rest == [1, 2, True, None, 6, None]
    assert [s["category"] for s in data["colon"]] == ["METHODS", "RESULTS"]
    assert [s["category"] for s in data["multi"]] == ["OBJECTIVE", "METHODS", "RESULTS"]
    assert [s["sentence"] for s in data["phrase"]] == [1, 1, 2, 2]
    assert [s["category"] for s in data["phrase"]] == ["OBJECTIVE", "METHODS", "RESULTS", "RESULTS"]
    for case in ("lines", "sentences", "labels"):
        assert not any("context" in s or "sentence" in s for s in data[case])
    for case, (text, *_) in CASES.items():
        for s in data[case]:
            assert text[s["start"]:s["end"]] == s["text"]
            for i in s.get("context", {}).get("indices", []):
                source = data[case][i - 1]
                assert source["basis"] == "heuristic" and source["paragraph"] == s["paragraph"]
