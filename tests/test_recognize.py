"""Run the published ES modules together, including their actual category tables."""

import json
from pathlib import Path
import shutil
import subprocess

import pytest


ROOT = Path(__file__).resolve().parents[1]
TRIALS = {
    "abstract": [
        ("Deep learning has been widely used for segmentation.", "BACKGROUND", "低"),
        ("Little is known about this effect.", "BACKGROUND", "高"),
        ("Previous studies found no benefit.", "BACKGROUND", "中"),
        ("We aimed to compare two groups.", "OBJECTIVE", "高"),
        ("We compared two groups.", "METHODS", "高"),
        ("The objective of this study was to describe study habits.", "OBJECTIVE", "高"),
        ("We aimed to test whether scores were higher.", "OBJECTIVE", "低"),
        ("Participants were randomly assigned to groups.", "METHODS", "高"),
        ("A p-value of less than 0.05 was considered significant.", "METHODS", "低"),
        ("We used surveys.", "METHODS", "中"),
        ("We enrolled 120 participants.", "METHODS", "高"),
        ("No difference was observed.", "RESULTS", "中"),
        ("The proposed model achieved a new state-of-the-art score.", "RESULTS", "中"),
        ("Overall accuracy was 92%.", "RESULTS", "低"),
        ("The difference persisted (p = .034).", "RESULTS", "中"),
        ("Experiments demonstrate that our system outperforms prior models.", "RESULTS", "高"),
        ("Our findings suggest a change in strategy.", "CONCLUSIONS", "高"),
        ("Future research should include more sources.", "CONCLUSIONS", "中"),
        ("There were 120 students.", "UNASSIGNED", None),
        ("Say results, methods and background.", "UNASSIGNED", None),
    ],
    "paper": [
        ("We examined the impact of feedback.", "INTRODUCTION", "中"),
        ("Data were collected from 120 patients.", "METHODS", "高"),
        ("Recall improved by 12%.", "RESULTS", "高"),
        ("These findings suggest that sleep matters.", "DISCUSSION", "高"),
        ("This discrepancy may reflect selection bias.", "DISCUSSION", "高"),
        ("In conclusion, the trial warrants replication.", "CONCLUSIONS", "高"),
    ],
    "paragraph": [
        ("Sleep plays an important role in learning.", "TOPIC", "低"),
        ("One major challenge is keeping a consistent voice.", "TOPIC", "中"),
        ("Timely feedback improves learning outcomes.", "CLAIM", "低"),
        ("We argue that readers need context.", "CLAIM", "高"),
        ("Students read more [3, 5–7].", "EVIDENCE", "中"),
        ("Lee et al. (2020) noted the same pattern.", "EVIDENCE", "中"),
        ("Readers recalled more details (Tan, 2022).", "EVIDENCE", "中"),
        ("However, scores rose by 12%.", "EVIDENCE", "低"),
        ("This may be because students reread the prompt.", "EXPLANATION", "中"),
        ("This suggests a ceiling effect.", "EXPLANATION", "高"),
        ("We now turn to feedback.", "TRANSITION", "高"),
        ("However, the situation remains complex.", "TRANSITION", "低"),
        ("In summary, feedback matters.", "SUMMARY", "高"),
        ("The sample included 20 students.", "UNASSIGNED", None),
        ("[12]", "UNASSIGNED", None),
        ("没有英文线索 [12]。", "UNASSIGNED", None),
    ],
}

CASES = {
    **{text: {"mode": mode, "text": text} for mode, trials in TRIALS.items() for text, *_ in trials},
    **{mode: {"mode": mode} for mode in TRIALS},
    "mixed": {"text": "We aimed to assess its effect and we recruited 120 students. Accuracy was 92%.\n"
                      "RESULTS: We recruited 120 students.\nLIMITATIONS: Accuracy increased by 12%."},
    "old": {"text": (ROOT / "examples/unlabeled.txt").read_text(encoding="utf-8")},
    "only_labels": {"split": "labels", "text": "We recruited 120 students. Accuracy increased by 12%."},
    "lines": {"split": "lines", "text": "We recruited 120 students. We recruited 120 students.\n"
                                       "METHODS: Accuracy increased by 12%."},
    "sentences": {"split": "sentences", "text": "RESULTS: We recruited 120 students. We used cards.\n"
                                                 "We aimed to measure recall."},
    "range": {"text": "\ufeff🧬  We\r\n  recruited  120  students. We recruited 120 students.\r\n"
                      "METHODS:\nAIM: Two sentences. One label."},
    "position": {"mode": "paragraph", "text": "Sleep plays an important role in learning. More follows."},
    "no_cues": {"text": "A note about 2022. A second note. Last of all."},
    "chapter": {"mode": "paper", "text": "We recruited 120 students.\n\n## New question\n"
                                         "Accuracy increased by 12%.\n2. Results\nWe used a test."},
    "empty": {"text": "METHODS:\nRESULTS:"},
}


@pytest.fixture(scope="module")
def results():
    node = shutil.which("node")
    if not node:
        pytest.skip("需要 Node.js 测试网页语言特征识别")
    script = """
        import {readFileSync} from 'node:fs';
        import {modes} from './docs/modes.js';
        import {analyze} from './docs/recognize.js';
        import {review} from './docs/review.js';
        const results = {};
        for (const [key, {text, mode = "abstract", split}] of Object.entries(JSON.parse(readFileSync(0)))) {
            const {categories, unlabelled} = modes[mode];
            const raw = text ?? unlabelled.text;
            const draft = analyze(raw, {mode, split}, categories);
            const notes = review(mode, draft.sections, categories);
            results[key] = {...draft, raw, notes};
        }
        process.stdout.write(JSON.stringify(results));
    """
    completed = subprocess.run(
        [node, "--input-type=module", "-e", script], input=json.dumps(CASES),
        cwd=ROOT, capture_output=True, encoding="utf-8", timeout=20,
    )
    assert completed.returncode == 0, completed.stderr
    return json.loads(completed.stdout)


@pytest.mark.parametrize(("text", "category", "level"), [
    case for trials in TRIALS.values() for case in trials
])
def test_language_cues(results, text, category, level):
    section, = results[text]["sections"]
    assert section["category"] == category
    assert section["confidence"] == level
    assert section["basis"] == ("heuristic" if level else "unassigned")
    assert section["label"] is None
    if level:
        assert section["candidates"][0]["signals"]
    else:
        assert section["reason"] == "weak"


@pytest.mark.parametrize(("mode", "categories", "counts"), [
    ("abstract", "BACKGROUND OBJECTIVE METHODS RESULTS CONCLUSIONS", [11, 8, 4, 4, 10]),
    ("paper", "INTRODUCTION METHODS RESULTS DISCUSSION CONCLUSIONS", [7, 8, 9, 9, 7]),
    ("paragraph", "TOPIC CLAIM EVIDENCE EXPLANATION SUMMARY", [10, 6, 6, 6, 5]),
])
def test_unlabelled_examples(results, mode, categories, counts):
    draft = results[mode]
    assert draft["word_count"] == sum(counts)
    assert [item["words"] for item in draft["sections"]] == counts
    assert [item["category"] for item in draft["sections"]] == categories.split()
    assert all(s["confidence"] == "高" for s in draft["sections"])
    assert not draft["warnings"]


def test_conflict_label_priority_and_low_confidence_review(results):
    draft = results["mixed"]
    ambiguous, weak, explicit, unknown = draft["sections"]
    assert ambiguous["category"] == "UNASSIGNED" and ambiguous["reason"] == "conflict"
    assert [(c["category"], c["score"]) for c in ambiguous["candidates"]] == [
        ("METHODS", 6), ("OBJECTIVE", 5)
    ]
    assert weak["category"] == "RESULTS" and weak["confidence"] == "低"
    assert explicit["category"] == "RESULTS" and explicit["basis"] == "Label"
    assert unknown["category"] == "UNASSIGNED" and unknown["label"] == "LIMITATIONS"
    assert all("confidence" not in item for item in (explicit, unknown))
    assert draft["notes"][0]["indices"] == [1, 4]
    assert draft["notes"][1]["indices"] == [2]
    assert "低置信度" in draft["notes"][1]["title"]


def test_separate_parsing_modes_and_no_double_counting(results):
    assert [s["category"] for s in results["old"]["sections"]] == [
        "OBJECTIVE", "METHODS", "UNASSIGNED", "CONCLUSIONS"
    ]
    only, = results["only_labels"]["sections"]
    assert only["category"] == "UNASSIGNED" and "candidates" not in only
    repeated, labelled = results["lines"]["sections"]
    assert repeated["candidates"][0]["score"] == 6
    assert labelled["basis"] == "Label" and labelled["category"] == "METHODS"
    assert [s["category"] for s in results["sentences"]["sections"]] == [
        "RESULTS", "RESULTS", "OBJECTIVE"
    ]
    assert [s["category"] for s in results["chapter"]["sections"]] == [
        "METHODS", "UNASSIGNED", "RESULTS"
    ]
    assert results["empty"]["word_count"] == 0 and not results["empty"]["sections"]


def test_position_requires_language_and_only_supplements_it(results):
    opening, unknown = results["position"]["sections"]
    assert opening["confidence"] == "中" and opening["candidates"][0]["position"]
    assert unknown["category"] == "UNASSIGNED"
    assert all(s["category"] == "UNASSIGNED" for s in results["no_cues"]["sections"])


def test_utf16_ranges_and_highlights_preserve_original_text(results):
    first, repeated, labelled = results["range"]["sections"]
    assert first["category"] == repeated["category"] == "METHODS"
    assert first["candidates"][0]["signals"][0]["quote"] == "We\r\n  recruited"
    assert labelled["text"] == "Two sentences. One label."
    assert len(results["range"]["warnings"]) == 1 and "跳过" in results["range"]["warnings"][0]
    for draft in results.values():
        raw = draft["raw"].encode("utf-16-le")
        previous = 0
        for i, s in enumerate(draft["sections"], 1):
            assert s["index"] == i and previous <= s["start"] < s["end"]
            previous = s["end"]
            body = raw[2*s["start"]:2*s["end"]]
            assert body.decode("utf-16-le") == s["text"]
            for candidate in s.get("candidates", []):
                for signal in candidate["signals"]:
                    match = signal["quote"].encode("utf-16-le")
                    assert signal["reason"] and match and body.startswith(match, 2*signal["at"])
