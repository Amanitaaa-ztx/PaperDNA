"""Check scoring with a mixed-role sentence, an unknown and an excluded clause."""
import json
from pathlib import Path
import shutil
import subprocess

import pytest


def test_scoring_respects_offsets_units_and_exclusions(tmp_path):
    node = shutil.which("node")
    if not node:
        pytest.skip("Node.js required for the evaluation script")
    data = [
        {"id": "A", "language": "en", "sentences": [
            {"text": "We aimed to assess recall using a validated scale.", "role": "OBJECTIVE",
             "parts": [{"text": "We aimed to assess recall", "role": "OBJECTIVE"},
                       {"text": "using a validated scale.", "role": "METHODS"}]},
            {"text": "No more details.", "role": "RESULTS"},
        ]},
        {"id": "B", "language": "zh", "sentences": [
            {"text": "本研究旨在研究速度。", "role": "OBJECTIVE"},
            {"text": "仅限于一所学校。", "role": "OTHER"},
        ]},
    ]
    refs = tmp_path / "private.json"
    refs.write_text(json.dumps(data), encoding="utf-8")
    run = subprocess.run([node, "tools/evaluate.mjs", str(refs)], check=True, capture_output=True,
                         encoding="utf-8", timeout=30, cwd=Path(__file__).resolve().parents[1])
    out = json.loads(run.stdout)
    assert out["all"]["n"] == 3 and out["all"]["correct"] == 1
    assert out["all"]["functionalMatches"] == 2 and out["all"]["missed"] == 1
    assert out["all"]["boundaries"] == [1, 1, 1] and out["all"]["unaligned"] == 0
    assert out["en"]["matched"] == 9 and out["en"]["amount"] == 12
    assert out["zh"]["matched"] == out["zh"]["amount"] == 9
    assert "amount" not in out["all"] and "validated" not in run.stdout and "学校" not in run.stdout
