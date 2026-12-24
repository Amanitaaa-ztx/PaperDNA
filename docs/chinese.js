// The entire draft shares a single measurement, even with English-only sections.
export const hasHan = text => /\p{Script=Han}/u.test(text);

// Unlike "结果显示", these are standalone headings that we cannot assign
// to a single role. Keep them separate, including after a known section.
export const extraHeading = /^(?:局限性|研究局限(?:性)?|关键词|关键字|创新点|基金项目|结果与讨论|结果和讨论|利益冲突|作者贡献|致谢|展望|研究意义)$/;
const wrapper = /^(?:[【［\[]\s*(?:中文)?摘\s*要\s*[】］\]]\s*[:：]?|(?:中文)?摘\s*要(?:\s*[:：]|\s+|$))\s*/u;
const marker = /[【［\[]\s*([\p{Script=Han}]{1,12})\s*[】］\]]\s*[:：]?|(?:^|(?<=[。！？；;…\s]))([\p{Script=Han}]{1,10})(?:\s*[:：]|(?=\s))/gu;

/** Chinese abstracts often place multiple labelled sections on one line.
 * Emit source ranges, never manufactured line breaks, to preserve selection.
 */
export function* labelledLines(text, ranges, labels, mode, manual) {
  let first = true;
  for (let {start, end} of ranges) {
    if (start === end) {
      yield {start, end};
      continue;
    }
    if (first && mode === "abstract") {
      start += wrapper.exec(text.slice(start, end))?.[0].length ?? 0;
      if (start === end) continue;
    }
    first = false;
    const line = text.slice(start, end);
    let cursor = start, head = null;
    for (const match of line.matchAll(marker)) {
      if ((manual || mode === "paper") && match.index > 0) break;
      const label = match[1] ?? match[2];
      const category = labels.get(label);
      if (!category && !match[1] && !extraHeading.test(label)) continue;
      const boundary = start + match.index;
      if (boundary > cursor) yield {start: cursor, end: boundary, head};
      cursor = boundary;
      head = {label, category, prefix: match[0].length};
    }
    yield {start: cursor, end, head};
  }
}

export function characterCount(text) {
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const rest = text.replace(/\p{Script=Han}/gu, " ");
  // Keep decimals and terms such as AI-assisted, BERT and GPT-4 together.
  const terms = rest.match(/[\p{L}\p{N}]+(?:[-'’‑][\p{L}\p{N}]+|[.．]\p{Nd}+)*/gu);
  return han + (terms?.length ?? 0);
}

export function measureDraft(paper) {
  const chinese = paper.sections.some(section => hasHan(section.text));
  paper.countUnit = chinese ? "字" : "词";
  if (chinese) {
    for (const section of paper.sections) section.words = characterCount(section.text);
    const nonempty = paper.sections.filter(section => section.words > 0);
    if (nonempty.length < paper.sections.length) {
      paper.warnings.push("没有可计数字词的分区已跳过。");
      paper.sections = nonempty;
    }
  }
  paper.word_count = paper.sections.reduce((sum, section) => sum + section.words, 0);
}
