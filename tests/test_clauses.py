"""Independent checks of sentence and clause boundaries in the browser modules."""

import json
from pathlib import Path
import re
import shutil
import subprocess

import pytest


ROOT = Path(__file__).resolve().parents[1]
# Insert ¶ at sentence boundaries and | at clause boundaries. The JS functions
# receive the unmarked text with a non-BMP prefix outside the selected range.
CASES = {
    "combined": (
        "为探讨睡眠质量对学习效率的影响，|本研究采用问卷调查法，|对来自三所学校的300名学生进行调查。¶"
        "结果显示，睡眠质量与学习效率呈显著正相关，|其中高中生群体的相关性更强。¶"
        "因此，改善睡眠质量可能有助于提高学习效率。"
    ),
    "cross_role": "The topic remains unclear,| our objective is to evaluate it.",
    "same_role": "The topic remains unclear, knowledge of its effects is limited.",
    "steps": "To evaluate feedback,| we recruited 150 participants,| then we recorded their scores.",
    "sequential": "我们招募了100名学生,| 随后，测量他们的反应时间，|结果显示，成绩提高了10%。",
    "contrast": "The first measure improved,| whereas the second measure was unchanged.",
    "semicolons": "Mean response time was unchanged;| accuracy improved by 15%.",
    "inference": "Accuracy improved by 15%,| suggesting an advantage for the second group.",
    "numbered": "结果显示：（1）学习效率显著提高；|（2）反应速度显著提升。",
    "inline_numbers": "①学习效率显著提高|②反应速度显著提升。",
    "roman": "We found (i) recall was higher,| (ii) ratings were similar.",
    "lead_ins": "我们认为，及时反馈有效。¶例如，成绩提高了10%。¶综上所述，仍需验证。",
    "shared_subject": "本研究旨在评估效果，并招募了120名志愿者。",
    "subject": "本研究以大学生为研究对象，分析社会支持对心理健康的影响。",
    "intro": "Based on what we measured, we calculated the final score.",
    "statistical": "Accuracy improved by 15%, 95% CI 5.2–24.3; p < 0.005; OR = 1.34.",
    "numerical": "检测结果显示，准确率为81.2%，召回率为77.9%，F值为79.5%。",
    "sample": "我们招募了1,200名学生，其中300名为男性，900名为女性。",
    "list": "We analyzed age, sex, weight, and scores, including 85,412 observations.",
    "short_list": "Three groups were studied: (1) control; (2) active; (3) placebo.",
    "nested": "本研究采用访谈法（分两组，分别记录“成绩提高；误差减少”），|然后分析结果。",
    "reference": "Scores rose (H. Allen, 2006; B. Young, 2008) [3, 5–7].¶ We then measured recall.",
    "name": "H. B. Smith et al. recorded mean latency of 300 ms.¶ Ms. Lee timed group A.¶ We agreed.",
    "not_a_name": "B.¶ C.",
    "latency": "Response time increased by 30 ms.¶ Next, we recorded 1.2 ms.",
    "abbreviations": "Dr. Green measured U.S. samples, e.g. in Fig. 2.¶ The mean was 4.6.",
    "quotation": "“Is it over?” the interviewer asked.¶ “Yes!”¶ She continued.",
    "quote": "She wrote “we recruited 100 students, we measured performance” in her report.",
    "unmatched": "One unmatched (bracket remained.¶ A new observation followed.",
    "latin_tokens": "Accuracy improved;we measured 32 responses,then we measured 40.",
    "whitespace": "🧬 We recruited 500 students;\u2002|we recorded the outcome.\r\n¶A new day.",
    "unicode_space": "We recruited 500 students;\u0085|we recorded each answer.",
    "not_a_space": "We recruited 500 students;\ufeffwe recorded each answer.",
    "repeated": "🧬我们招募了120名学生；|我们招募了120名学生。¶我们招募了120名学生。",
    "weak_evidence": "其中有120名学生，|采用问卷调查法收集数据。",
    "hard_break": "We recruited\r\n  300 students\r\n \t\r\n¶New paragraph\u2029¶Third paragraph.",
    "soft_break": "本研\r\n  究旨在分析数据。¶初步结果\n尚待验证。",
}


@pytest.fixture(scope="module")
def split_cases():
    node = shutil.which("node")
    if not node:
        pytest.skip("需要 Node.js 测试自然句与分句边界")
    script = """
        import {readFileSync} from 'node:fs';
        import {sentenceUnits} from './docs/units.js';
        import {clauseUnits} from './docs/clauses.js';
        // Supply an isolated weak cue and two roles. Other cases rely on syntax.
        function classify(s) {
            if (s.includes("120名学生")) return {category:"UNASSIGNED", reason:"weak",
                candidates:[{category:"METHODS", score:1}]};
            const category = /our objective|To evaluate/.test(s) ? "OBJECTIVE"
                : /unclear|knowledge/.test(s) ? "BACKGROUND" : "UNASSIGNED";
            return {category, candidates: []};
        }
        const results = {};
        for (const [name, raw] of Object.entries(JSON.parse(readFileSync(0, 'utf8')))) {
            const prefix = '🧪\\r\\n';
            const text = prefix + raw + ' end';
            const range = {start: prefix.length, end: prefix.length + raw.length};
            results[name] = [...sentenceUnits(text, range)].map(sentence =>
                ({sentence, clauses: clauseUnits(text, sentence, classify)}));
        }
        process.stdout.write(JSON.stringify(results));
    """
    raw = {key: case.replace("¶", "").replace("|", "") for key, case in CASES.items()}
    result = subprocess.run(
        [node, "--input-type=module", "-e", script], cwd=ROOT,
        input=json.dumps(raw), capture_output=True, encoding="utf-8", timeout=20,
    )
    assert result.returncode == 0, result.stderr
    return json.loads(result.stdout)


@pytest.mark.parametrize("name", CASES)
def test_original_spans_and_boundaries(split_cases, name):
    marked = CASES[name]
    rows = split_cases[name]
    expected = [[s.strip() for s in sentence.split("|")] for sentence in marked.split("¶")]
    assert [[s["text"] for s in row["clauses"]] for row in rows] == expected
    raw = "🧪\r\n" + marked.replace("¶", "").replace("|", "")
    utf16 = raw.encode("utf-16-le")
    previous = len("🧪\r\n".encode("utf-16-le")) // 2
    for item in rows:
        sentence, clauses = item["sentence"], item["clauses"]
        assert sentence["start"] == clauses[0]["start"]
        assert sentence["end"] == clauses[-1]["end"]
        for unit in [sentence, *clauses]:
            assert set(unit) == {"start", "end", "text", "words"}
            start, end = unit["start"], unit["end"]
            assert utf16[2 * start:2 * end].decode("utf-16-le") == unit["text"]
            assert unit["words"] == len(unit["text"].split()) > 0
        for clause in clauses:
            assert previous <= clause["start"] < clause["end"]
            gap = utf16[2 * previous:2 * clause["start"]].decode("utf-16-le")
            assert not gap.strip()
            previous = clause["end"]
    assert previous * 2 == len(utf16)
    if not re.search(r"[\u3400-\u9fff]", marked):
        assert sum(c["words"] for row in rows for c in row["clauses"]) == len(raw.split()) - 1
