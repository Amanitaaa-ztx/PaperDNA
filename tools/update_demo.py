"""Refresh the static Pages example using only the repository's fictional data."""

from html import escape
from pathlib import Path

from src.metrics import spans
from src.parse import CATEGORIES, parse_text


ROOT = Path(__file__).resolve().parents[1]
PAGE = ROOT / "docs" / "index.html"
START = "<!-- example:start -->"
END = "<!-- example:end -->"


def example_html() -> str:
    sample = (ROOT / "examples" / "feedback.txt").read_text(encoding="utf-8")
    result = parse_text(sample, title="Feedback in image reading", source="sample_text")
    sections = result["sections"]
    segments, rows = [], []
    for section, span in zip(sections, spans(result), strict=True):
        category = CATEGORIES[section["category"]]
        segments.append(
            f'<span style="left:{span.start / 10:g}%;right:{100 - span.end / 10:g}%;'
            f'background:{category.color}"></span>'
        )
        rows.append(
            f'<tr style="--category:{category.color}">'
            f'<th scope="row"><span class="number">{span.index:02}</span>'
            f'{category.name}<small lang="en">{escape(section["label"])}</small></th>'
            f'<td lang="en">{escape(section["text"])}</td>'
            f'<td>{section["words"]}</td><td>{span.share:.0%}</td></tr>'
        )
    return "\n".join([
        START,
        '<div class="sample-head">',
        f'<h3 lang="en">{escape(result["title"])}</h3>',
        '<span class="fiction">虚构样例</span>',
        f'<p><b>{result["word_count"]}</b> 词 <i></i> <b>{len(sections)}</b> 段</p>',
        '</div>',
        '<div class="strip" aria-hidden="true">',
        *segments,
        '</div>',
        '<table aria-label="各段原文、词数及占比">',
        '<thead><tr><th>段落</th><th>原文</th><th>词数</th><th>占比</th></tr></thead>',
        '<tbody>',
        *rows,
        '</tbody></table>',
        END,
    ])


if __name__ == "__main__":
    page = PAGE.read_text(encoding="utf-8")
    before, block = page.split(START)
    _, after = block.split(END)
    PAGE.write_text(before + example_html() + after, encoding="utf-8", newline="\n")
