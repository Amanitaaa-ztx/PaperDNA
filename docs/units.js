import {extraHeading, hasHan, labelledLines} from "./chinese.js";

// Keep offsets in the original string, including CRLF and surrogate pairs.
// These are the units used by textarea.setSelectionRange().
export const space = /[\p{White_Space}\x1c-\x1f]/u;
const spaces = /[\p{White_Space}\x1c-\x1f]+/gu;
const lineBreak = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/gu;
const defaults = {paper: "全文 A", paragraph: "段落 A", abstract: "摘要 A"};

export function trimRange(text, start, end) {
  while (start < end && space.test(text[start])) start++;
  while (end > start && space.test(text[end - 1])) end--;
  return {start, end};
}

function* lines(text) {
  let start = text.startsWith("\uFEFF") ? 1 : 0;
  for (const match of text.matchAll(lineBreak)) {
    yield trimRange(text, start, match.index);
    start = match.index + match[0].length;
  }
  yield trimRange(text, start, text.length);
}

function key(label) {
  return label.trim().replace(spaces, " ").toUpperCase();
}

function heading(line, labels, paper, standalone) {
  const colon = line.search(/[:：]/);
  if (colon < 0 && !standalone) return null;

  let label = (colon < 0 ? line : line.slice(0, colon)).trim();
  const markdown = paper && /^#{1,6}\s+/.test(label);
  if (markdown) label = label.replace(/^#{1,6}\s+/, "").replace(/\s+#+$/, "");
  const numbering = paper && /^(?:第[一二三四五六七八九十百零〇\d]+[章节篇]|[一二三四五六七八九十百]+[、.．]|[（(][一二三四五六七八九十百\d]+[）)]|\d+(?:[.．]\d+)*[.)．、]?(?=\s|\p{Script=Han}))\s*/u.exec(label);
  if (numbering) label = label.slice(numbering[0].length);
  if (!label) return null;

  const normalized = hasHan(label) ? label.replace(/\s+/g, "") : key(label);
  const category = labels.get(normalized);
  // Only treat unknowns as headings with explicit cues. A normal sentence
  // mentioning a known label, or a numbered sentence ending in ".", is prose.
  const uppercase = /^[A-Z]+(?:\s+[A-Z]+){0,4}$/.test(label);
  const numberedTitle = numbering && (/^[A-Z][\w-]*(?:\s+[\w-]+){0,6}$/.test(label) ||
    (hasHan(label) && !/^\d+$/.test(numbering[0].trim()) && /^[\p{L}\d\s、-]{1,24}$/u.test(label)));
  if (!category && !markdown && !numberedTitle && !uppercase && !extraHeading.test(normalized)) return null;
  return {label, category, prefix: colon < 0 ? line.length : colon + 1};
}

function* blocks(text, labels, mode, split) {
  const manual = split === "lines";
  const paper = mode === "paper";
  const grouped = !manual && (paper || (mode === "abstract" && split !== "sentences"));
  let pending = null;
  for (const {start, end, head: inline} of labelledLines(text, lines(text), labels, mode, manual)) {
    if (start === end) {
      // A chapter may span several paragraphs. Unheaded prose is instead
      // grouped by blank lines so it remains available for manual review.
      if ((!grouped || paper) && pending && !pending.label) {
        yield pending;
        pending = null;
      }
      continue;
    }
    const head = inline ?? heading(text.slice(start, end), labels, paper, grouped);
    if (head || manual) {
      if (pending) yield pending;
      const block = {
        start: start + (head?.prefix ?? 0), end,
        label: head?.label ?? null, category: head?.category,
      };
      // An explicit sentence label applies to this line only.
      if (!grouped) {
        yield block;
        pending = null;
      } else {
        pending = block;
      }
    } else if (pending) {
      pending.end = end;
    } else {
      pending = {start, end, label: null};
    }
  }
  if (pending) yield pending;
}

// Mask the interiors of matched pairs only. A missing close in pasted text
// must not consume the rest of a paragraph. Offsets are original UTF-16 units.
const pairs = new Map(["()", "[]", "{}", "（）", "［］", "【】", "《》", "“”", "‘’", "「」", "『』"]
  .map(pair => [pair[0], pair[1]]));
const delimiters = /[()[\]{}（）［］【】《》“”‘’「」『』"']/gu;

export function protectedInterior(body) {
  const mask = new Uint8Array(body.length);
  const stack = [], closed = [];
  for (const {0: mark, index} of body.matchAll(delimiters)) {
    if ((mark === "'" || mark === "’") && /[\p{L}\d]/u.test(body[index - 1] ?? "") &&
        (stack.at(-1)?.close !== mark || /[\p{L}\d]/u.test(body[index + 1] ?? ""))) continue;
    if (stack.at(-1)?.close === mark) {
      closed.push([stack.pop().start, index]);
    } else if (pairs.has(mark) || mark === '"' || mark === "'") {
      stack.push({start: index, close: pairs.get(mark) ?? mark});
    }
  }
  // Outer ranges close last. Fill each position at most once, even if nested.
  for (const [start, end] of closed.reverse()) {
    if (!mask[start]) mask.fill(1, start + 1, end);
  }
  return mask;
}

// Conservative English exceptions, not a semantic sentence classifier.
const abbreviation = /(?:^|[^a-z])(?:(?:[a-z]\.){2,}|(?:dr|prof|mr|mrs|ms|sr|jr|vs|figs?|eqs?|refs?|nos?|vol|pp|cf|approx|et\s+al)\.)$/i;
const ending = /[.?!。！？…]+["'”’»)\]}）】」』]*/gu;

function inAbbreviation(body, cursor, stop) {
  const before = body.slice(Math.max(cursor, stop - 40), stop);
  if (/\d\s*ms\.$/i.test(before)) return false; // milliseconds vs Ms. Smith
  if (abbreviation.test(before)) return true;
  const name = body.slice(stop, stop + 40).trimStart().replace(/^(?:\p{Lu}\.\s*){1,3}/u, "");
  // Look past any additional initials for a surname. Standalone "A. B."
  // remains two sentences, and "Group A." does not attach to the next one.
  if (/(?:^|[^\p{L}])\p{Lu}\.$/u.test(before) &&
      !/\b(?:group|sample|arm|class|trial|type|case|condition|model|phase|task|method|set|table|figure) [A-Z]\.$/i.test(before) &&
      /^(?!(?:We|The|They|It|This|These|In|Our|Then|Next|However|Results|Participants)\b)\p{Lu}\p{L}/u.test(name)) return true;
  return /(?:^|[：:；;])\s*\d{1,2}\.$/.test(before); // numbered item, not "Fig. 2."
}

function* sentenceParts(text, {start, end}) {
  const body = text.slice(start, end);
  const mask = protectedInterior(body);
  const english = !hasHan(body);
  let cursor = 0;
  for (const match of body.matchAll(ending)) {
    const stop = match.index + match[0].length;
    if (mask[stop - 1]) continue;
    if (stop < body.length && (english || /^[.?!]/.test(match[0])) && !space.test(body[stop])) {
      continue; // Decimals, URLs, and non-final dots in abbreviations.
    }
    if (match[0] === "." && inAbbreviation(body, cursor, stop)) continue;
    if (mask[match.index] && /^\s*(?:[,，、；;：:]|[a-z])/.test(body.slice(stop, stop + 12))) continue;
    yield unit(text, trimRange(text, start + cursor, start + stop));
    cursor = stop;
  }
  if (cursor < body.length) yield unit(text, trimRange(text, start + cursor, end));
}

export function unit(text, {start, end}) {
  const body = text.slice(start, end);
  return {start, end, text: body, words: body.split(spaces).length};
}

export function* sentenceUnits(text, {start, end}) {
  // A single newline is often a soft wrap from a PDF. A blank line or a
  // paragraph separator starts fresh even if the previous sentence lacks a dot.
  let cursor = start, previous = start;
  for (const match of text.slice(start, end).matchAll(lineBreak)) {
    const at = start + match.index;
    if (match[0] === "\u2029" || trimRange(text, previous, at).start === at) {
      const part = trimRange(text, cursor, at);
      if (part.start < part.end) yield* sentenceParts(text, part);
      cursor = at + match[0].length;
    }
    previous = at + match[0].length;
  }
  yield* sentenceParts(text, trimRange(text, cursor, end));
}

/** Split papers into chapters, paragraphs into sentences, or any mode by line. */
export function parseUnits(text, {mode, title = "", source = "paste", split = "auto"}, categories) {
  const labels = new Map();
  for (const [name, {aliases = []}] of Object.entries(categories)) {
    if (name === "UNASSIGNED") continue;
    for (const label of [name, ...aliases]) labels.set(key(label), name);
  }
  const sections = [], warnings = [];
  let word_count = 0;
  const manual = split === "lines";
  for (const block of blocks(text, labels, mode, split)) {
    const {start, end} = trimRange(text, block.start, block.end);
    if (start === end) {
      warnings.push("「" + block.label + "」没有正文，已跳过。");
      continue;
    }
    const parts = (mode === "paragraph" && !manual) || split === "sentences"
      ? sentenceUnits(text, {start, end}) : [unit(text, {start, end})];
    for (const part of parts) {
      word_count += part.words;
      sections.push({
        index: sections.length + 1,
        label: block.label, category: block.category ?? "UNASSIGNED",
        basis: block.category ? "Label" : "unassigned",
        ...part,
      });
    }
  }
  if (!sections.length) warnings.push("没有可统计的正文。");
  return {title: title.trim() || defaults[mode], source, word_count, sections, warnings};
}
