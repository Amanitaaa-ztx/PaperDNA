// Match Python's str.split() and str.splitlines(), including NEL and the
// information separators. JavaScript's \s also treats a mid-text BOM as space.
const space = /[\p{White_Space}\x1c-\x1f]/u;
const spaces = /[\p{White_Space}\x1c-\x1f]+/gu;
const lineBreak = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/gu;

function strip(value) {
  let start = 0, end = value.length;
  while (start < end && space.test(value[start])) start++;
  while (end > start && space.test(value[end - 1])) end--;
  return value.slice(start, end);
}

function* textParts(text, labels) {
  let label = null, category = null, start = text.startsWith("\uFEFF") ? 1 : 0;
  for (const match of text.matchAll(/[^\n\r\v\f\x1c-\x1e\x85\u2028\u2029]+/gu)) {
    const offset = Math.max(start, match.index);
    const line = text.slice(offset, match.index + match[0].length);
    const colon = line.search(/[:：]/);
    const heading = strip(colon < 0 ? line : line.slice(0, colon));
    const normalized = heading.replace(spaces, " ");
    const known = labels.get(normalized.toUpperCase());
    if (known || (colon >= 0 && /^[A-Z]+(?: [A-Z]+){0,4}$/.test(normalized))) {
      if (label || strip(text.slice(start, offset))) yield {label, category, start, end: offset};
      label = heading;
      category = known;
      start = offset + (colon < 0 ? line.length : colon + 1);
    }
  }
  if (label || strip(text.slice(start))) yield {label, category, start, end: text.length};
}

/** Parse locally using the category table generated from src.parse.CATEGORIES. */
export function parseText(text, {title = "", source = "paste", ranges = false, warnUnassigned = true} = {}, categories) {
  const labels = new Map();
  for (const [name, {aliases}] of Object.entries(categories)) {
    if (name === "UNASSIGNED") continue;
    for (const label of [name, ...aliases]) labels.set(label, name);
  }

  const sections = [], warnings = [];
  let position = 0, word_count = 0;
  for (const {label, category, start, end} of textParts(text, labels)) {
    position++;
    const original = strip(text.slice(start, end));
    const body = original.replace(lineBreak, "\n");
    if (!body) {
      warnings.push("输入第 " + position + " 段没有正文，已跳过。");
      continue;
    }
    const index = sections.length + 1;
    if (!category && warnUnassigned) {
      warnings.push(label
        ? "第 " + index + " 段标签「" + label + "」未知，保留为未分类。"
        : "第 " + index + " 段无可用标签，保留为未分类，请检查格式。");
    }
    const words = body.split(spaces).length;
    word_count += words;
    sections.push({
      index, label, category: category || "UNASSIGNED",
      basis: category ? "Label" : "unassigned", text: body, words,
    });
    if (ranges) {
      const offset = text.indexOf(original, start);
      Object.assign(sections.at(-1), {start: offset, end: offset + original.length});
    }
  }
  if (!sections.length) warnings.push("没有可统计的正文。");
  return {title: strip(title) || "摘要 A", source, word_count, sections, warnings};
}

/** Use cumulative word counts so adjacent segments share the same boundary. */
export function spans({sections, word_count: total}) {
  if (!total) return [];
  let cumulative = 0, end = 0;
  return sections.map(({index, words}) => {
    const start = end;
    cumulative += words;
    end = 1000 * cumulative / total;
    return {index, share: words / total, start, end};
  });
}
