import json
from pathlib import Path
import subprocess
import sys


def run_cli(*args):
    return subprocess.run(
        [sys.executable, "-m", "src", *args],
        cwd=Path(__file__).resolve().parents[1],
        capture_output=True, encoding="utf-8",
    )


def test_default_output_omits_body():
    output = run_cli("examples/feedback.txt")
    assert output.returncode == 0
    assert "摘要 A · 20 词 · 4 段" in output.stdout
    assert "02 方法  6 词  30%  Label" in output.stdout
    assert "Students" not in output.stdout + output.stderr


def test_json_output():
    output = run_cli("examples/feedback.xml", "--title", "阅读 & 反馈", "--json")
    assert output.returncode == 0
    result = json.loads(output.stdout)
    assert result["title"] == "阅读 & 反馈"
    assert result["sections"][2]["text"] == "Students revisited more images."
    assert result["source"] == "sample_xml"


def test_bad_file(tmp_path):
    path = tmp_path / "bad.xml"
    path.write_text("<Abstract>private", encoding="utf-8")
    output = run_cli(path)
    assert output.returncode != 0
    assert "格式错误" in output.stderr
    assert "private" not in output.stderr and "Traceback" not in output.stderr
