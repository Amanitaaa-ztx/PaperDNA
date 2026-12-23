"""Word-based measurements shared by the parser and output formats."""

from collections import Counter
from typing import Literal, NamedTuple, TypedDict


class Section(TypedDict):
    index: int
    label: str | None
    category: str
    basis: Literal["NlmCategory", "Label", "unassigned"]
    text: str
    words: int


class Abstract(TypedDict):
    title: str
    source: Literal["paste", "sample_text", "sample_xml"]
    word_count: int
    sections: list[Section]
    warnings: list[str]


class Span(NamedTuple):
    index: int
    share: float
    start: float
    end: float


def count_words(text: str) -> int:
    return len(text.split())


def spans(abstract: Abstract) -> list[Span]:
    """Measure each segment on a scale from 0 to 1000 without rounding widths."""
    total = abstract["word_count"]
    if not total:
        return []
    result = []
    cumulative = 0
    left = 0.0
    for section in abstract["sections"]:
        cumulative += section["words"]
        right = 1000 * cumulative / total
        result.append(Span(section["index"], section["words"] / total, left, right))
        left = right
    return result


def category_counts(abstract: Abstract) -> dict[str, int]:
    counts = Counter()
    for section in abstract["sections"]:
        counts[section["category"]] += section["words"]
    return dict(counts)
