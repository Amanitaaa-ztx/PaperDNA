import {characterCount} from "./chinese.js";

// Boundary keys are UTF-16 offsets of the next non-blank character in the
// original manuscript. Editing the manuscript invalidates the whole map.
export function splitPoint(section, offset, unit) {
  if (!section.sentence || section.label || offset <= 0 || offset >= section.text.length) return null;
  const left = section.text.slice(0, offset).trimEnd();
  const right = section.text.slice(offset).trimStart();
  if (!left || !right || /[\uD800-\uDBFF]$/.test(left) || /^\p{M}/u.test(right)) return null;
  const count = value => unit === "字" ? characterCount(value) : value.split(/\s+/u).length;
  if (!characterCount(left) || !characterCount(right) ||
      count(left) + count(right) !== section.words) return null;
  return section.end - right.length;
}

export function canMerge(section, next) {
  return !!(section.sentence && next && section.paragraph === next.paragraph &&
    !section.label && !next.label);
}

function part(text, section, start, end) {
  const body = text.slice(start, end).trimEnd();
  const span = {...section, start, end: start + body.length, text: body, words: body.split(/\s+/u).length};
  if (span.softBoundaries) {
    span.softBoundaries = span.softBoundaries.filter(hint => start < hint.at && hint.at < span.end);
    if (!span.softBoundaries.length) delete span.softBoundaries;
  }
  return span;
}

export function adjustBoundaries(text, sections, changes) {
  if (!changes?.size) return sections;
  const result = [];
  const added = [...changes.keys()].filter(x => changes.get(x)).sort((a, b) => a - b);
  let i = 0;
  for (const s of sections) {
    if (s.label) {
      result.push(s);
      continue;
    }
    let start = s.start, base = s;
    if (changes.get(start) === false && result.length && canMerge(result.at(-1), s)) {
      base = result.pop();
      start = base.start;
      if (s.softBoundaries) {
        base.softBoundaries = [...(base.softBoundaries ?? []), ...s.softBoundaries];
      }
    }
    while (i < added.length && added[i] < s.end) {
      const cut = added[i++];
      if (cut <= s.start) continue;
      result.push(part(text, base, start, cut));
      start = cut;
      base = {...s, functionStart: true};
    }
    result.push(part(text, base, start, s.end));
  }
  return result;
}
