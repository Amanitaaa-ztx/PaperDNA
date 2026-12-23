"""Parse line-oriented English abstracts and local Abstract XML fragments."""

import re
import xml.etree.ElementTree as ET
from collections.abc import Iterable, Iterator
from typing import Literal, NamedTuple

from .metrics import Abstract, Section, count_words


class Category(NamedTuple):
    name: str
    color: str
    aliases: tuple[str, ...]


CATEGORIES = {
    "BACKGROUND": Category("背景", "#3777C4", ("INTRODUCTION",)),
    "OBJECTIVE": Category("目的", "#8455B5", ("OBJECTIVES", "AIM", "PURPOSE")),
    "METHODS": Category("方法", "#D99728", ("METHOD", "MATERIALS AND METHODS")),
    "RESULTS": Category("结果", "#19866F", ("RESULT", "FINDINGS")),
    "CONCLUSIONS": Category("结论", "#CB565A", ("CONCLUSION",)),
    "UNASSIGNED": Category("未分类", "#89919C", ()),
}
LABELS = {
    label: category
    for category, info in CATEGORIES.items()
    if category != "UNASSIGNED"
    for label in (category, *info.aliases)
}
SHORT_HEADING = re.compile(r"[A-Z]+(?:\s+[A-Z]+){0,4}")


class _Part(NamedTuple):
    label: str | None
    nlm: str | None
    text: str


def _key(value: str | None) -> str:
    return " ".join((value or "").upper().split())


def _text_parts(text: str) -> Iterator[_Part]:
    label = None
    lines = []
    for line in text.splitlines():
        if not line.strip() and not lines:
            continue
        parts = re.split("[:：]", line, maxsplit=1)
        heading = parts[0].strip()
        if _key(heading) in LABELS or (
            len(parts) == 2 and SHORT_HEADING.fullmatch(heading)
        ):
            if label or lines:
                yield _Part(label, None, "\n".join(lines))
            label = heading
            lines = [parts[1].lstrip()] if len(parts) == 2 else []
        else:
            lines.append(line)
    if label or lines:
        yield _Part(label, None, "\n".join(lines))


def _assemble(
    parts: Iterable[_Part],
    title: str,
    source: Literal["paste", "sample_text", "sample_xml"],
) -> Abstract:
    sections: list[Section] = []
    warnings = []
    for position, part in enumerate(parts, 1):
        text = part.text.strip()
        if not text:
            warnings.append(f"输入第 {position} 段没有正文，已跳过。")
            continue
        index = len(sections) + 1
        label_category = LABELS.get(_key(part.label))
        nlm = _key(part.nlm)
        if nlm in CATEGORIES and nlm != "UNASSIGNED":
            category, basis = nlm, "NlmCategory"
            if label_category and label_category != nlm:
                warnings.append(f"第 {index} 段标签与 NlmCategory 冲突，采用 {nlm}。")
        elif label_category:
            category, basis = label_category, "Label"
        else:
            category, basis = "UNASSIGNED", "unassigned"
            if part.label:
                warnings.append(f"第 {index} 段标签「{part.label}」未知，保留为未分类。")
            else:
                warnings.append(f"第 {index} 段无可用标签，保留为未分类，请检查格式。")
        sections.append(Section(
            index=index, label=part.label, category=category,
            basis=basis, text=text, words=count_words(text),
        ))
    if not sections:
        warnings.append("没有可统计的正文。")
    return Abstract(
        title=title.strip() or "摘要 A",
        source=source,
        word_count=sum(section["words"] for section in sections),
        sections=sections,
        warnings=warnings,
    )


def parse_text(
    text: str, *, title: str = "", source: Literal["paste", "sample_text"] = "paste"
) -> Abstract:
    return _assemble(_text_parts(text.removeprefix("\ufeff")), title, source)


class _FragmentBuilder(ET.TreeBuilder):
    def doctype(self, name, pubid, system):
        raise ValueError("XML 片段不支持 DOCTYPE。")


def parse_xml(xml: str, *, title: str = "") -> Abstract:
    try:
        root = ET.fromstring(xml, parser=ET.XMLParser(target=_FragmentBuilder()))
    except ET.ParseError as error:
        raise ValueError(f"XML 格式错误（第 {error.position[0]} 行）。") from error
    if root.tag != "Abstract":
        raise ValueError("XML 根元素必须为 Abstract。")
    nodes = root.findall("AbstractText")
    if not nodes:
        raise ValueError("Abstract 下缺少直接子元素 AbstractText。")
    parts = (
        _Part(
            node.get("Label", "").strip() or None,
            node.get("NlmCategory"),
            "".join(node.itertext()),
        )
        for node in nodes
    )
    return _assemble(parts, title, "sample_xml")
