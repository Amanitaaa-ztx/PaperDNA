// Match Python's str.split() and str.splitlines(), including NEL and the
// information separators. JavaScript's \s also treats a mid-text BOM as space.
const space = /[\p{White_Space}\x1c-\x1f]/u;
const spaces = /[\p{White_Space}\x1c-\x1f]+/gu;
const lineBreak = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/u;

function strip(value) {
  let start = 0, end = value.length;
  while (start < end && space.test(value[start])) start++;
  while (end > start && space.test(value[end - 1])) end--;
  return value.slice(start, end);
}

function* textParts(text, labels) {
  let label = null, category = null, lines = [];
  for (const line of text.replace(/^\uFEFF/, "").split(lineBreak)) {
    if (!lines.length && !strip(line)) continue;
    const colon = line.search(/[:：]/);
    const heading = strip(colon < 0 ? line : line.slice(0, colon));
    const normalized = heading.replace(spaces, " ");
    const known = labels.get(normalized.toUpperCase());
    if (known || (colon >= 0 && /^[A-Z]+(?: [A-Z]+){0,4}$/.test(normalized))) {
      if (label || lines.length) yield {label, category, lines};
      label = heading;
      category = known;
      lines = colon < 0 ? [] : [line.slice(colon + 1)];
    } else {
      lines.push(line);
    }
  }
  if (label || lines.length) yield {label, category, lines};
}

/** Parse locally using the category table generated from src.parse.CATEGORIES. */
export function parseText(text, {title = "", source = "paste"} = {}, categories) {
  const labels = new Map();
  for (const [name, {aliases}] of Object.entries(categories)) {
    if (name === "UNASSIGNED") continue;
    for (const label of [name, ...aliases]) labels.set(label, name);
  }

  const sections = [], warnings = [];
  let position = 0, word_count = 0;
  for (const {label, category, lines} of textParts(text, labels)) {
    position++;
    const body = strip(lines.join("\n"));
    if (!body) {
      warnings.push("输入第 " + position + " 段没有正文，已跳过。");
      continue;
    }
    const index = sections.length + 1;
    if (!category) {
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
