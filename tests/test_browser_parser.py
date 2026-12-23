"""Compare the actual Pages module to the Python reference implementation."""

import json
from pathlib import Path
import shutil
import subprocess

import pytest

from src.metrics import spans
from src.parse import CATEGORIES, LABELS, parse_text


ROOT = Path(__file__).resolve().parents[1]
CASES = {
    "empty": "",
    "whitespace": "\n\u2002 \r\t\u0085\u00a0",
    "no_body": "METHODS\nRESULT: \n",
    "aliases": "\n".join(f"{label.title()} ： We tested." for label in LABELS),
    "multiline": (
        "\ufeffPreface.\rIntroduction\r\nLine one: RESULTS: here.\r\nnext line.\n\n"
        "More.\n  Materials  and\tMethods  ： A ratio 3:1 and 2：1."
    ),
    "unknown": (
        "LIMITATIONS: Here.\nONE TWO THREE FOUR FIVE： Short.\n"
        "ONE TWO THREE FOUR FIVE SIX: Long.\nNotes: Keep.\nOTHER"
    ),
    "repeated": "METHODS: One.\nRESULTS: Two.\nMETHODS: Three.",
    "empty_gaps": "AIM:\n\nMETHODS\nRead.\nResults:\nCONCLUSION: OK.\nAIM:",
    "markup": 'RESULTS: <img src="x"> & <b>text</b>.',
    "tokens": "OBJECTIVE: AI-assisted\t92% , … 中文 🧬\u3000word",
    "unicode_space": "AIM: A\u00a0B\ufeffC\x1fD.\x85RESULTS: E.\u2028Next.\u2029Done.",
    "line_breaks": "AIM: A.\vB.\fC.\x1cMETHOD: D.\x1dE.\x1eF.",
    "long_short": "METHODS: " + "run " * 5000 + "\nMETHODS: x\nRESULT: done.",
    **{
        path.stem: path.read_text(encoding="utf-8")
        for path in (ROOT / "examples").glob("*.txt")
    },
}


def options(name):
    if name == "feedback":
        return {"title": "  Feedback in image reading ", "source": "sample_text"}
    if name == "markup":
        return {"title": " A & B < C "}
    return {}


@pytest.fixture(scope="module")
def browser_results():
    node = shutil.which("node")
    if not node:
        pytest.skip("需要 Node.js 才能对照测试浏览器解析器")
    # Import the source as ESM without requiring package.json. Cases use stdin.
    harness = """
        import {readFileSync} from 'node:fs';
        const code = readFileSync('docs/parser.js').toString('base64');
        const {parseText, spans} = await import('data:text/javascript;base64,' + code);
        const {categories, cases} = JSON.parse(readFileSync(0, 'utf8'));
        const results = {};
        for (const [name, {text, options}] of Object.entries(cases)) {
            const result = parseText(text, options, categories);
            results[name] = {result, spans: spans(result)};
        }
        process.stdout.write(JSON.stringify(results));
    """
    data = {
        "categories": {key: info._asdict() for key, info in CATEGORIES.items()},
        "cases": {key: {"text": text, "options": options(key)} for key, text in CASES.items()},
    }
    completed = subprocess.run(
        [node, "--input-type=module", "-e", harness],
        cwd=ROOT, input=json.dumps(data), capture_output=True, encoding="utf-8", timeout=30,
    )
    assert completed.returncode == 0, completed.stderr
    return json.loads(completed.stdout)


@pytest.mark.parametrize("name", CASES)
def test_browser_matches_python(name, browser_results):
    expected = parse_text(CASES[name], **options(name))
    assert browser_results[name]["result"] == expected
    assert browser_results[name]["spans"] == [span._asdict() for span in spans(expected)]
