"""Run PaperDNA against a local UTF-8 text file or XML fragment."""

import argparse
import json
import sys
from pathlib import Path

from .metrics import spans
from .parse import CATEGORIES, parse_text, parse_xml


def main() -> None:
    parser = argparse.ArgumentParser(description="离线解析英文结构化摘要")
    parser.add_argument("file", type=Path, help="UTF-8 纯文本或 .xml 片段")
    parser.add_argument("--title", default="", help="单独提供标题，不计入词数")
    parser.add_argument("--json", action="store_true", help="输出含原文的 JSON")
    args = parser.parse_args()
    try:
        text = args.file.read_text(encoding="utf-8-sig")
        if args.file.suffix.lower() == ".xml":
            result = parse_xml(text, title=args.title)
        else:
            examples = Path(__file__).resolve().parents[1] / "examples"
            source = "sample_text" if args.file.resolve().parent == examples else "paste"
            result = parse_text(text, title=args.title, source=source)
    except (OSError, ValueError) as error:
        parser.error(str(error))

    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return
    print(f"{result['title']} · {result['word_count']} 词 · {len(result['sections'])} 段")
    for section, span in zip(result["sections"], spans(result), strict=True):
        name = CATEGORIES[section["category"]].name
        percent = f"{span.share * 100:.1f}".removesuffix(".0")
        print(f"{span.index:02} {name}  {section['words']} 词  {percent}%  {section['basis']}")
    for warning in result["warnings"]:
        print(f"提示：{warning}", file=sys.stderr)


if __name__ == "__main__":
    # Windows pipes otherwise inherit the legacy code page even for JSON.
    if sys.platform == "win32":
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    main()
