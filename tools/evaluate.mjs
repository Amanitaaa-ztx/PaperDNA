// Run on local references only. Output contains no abstract text or cue excerpts.
import {readFileSync} from "node:fs";
import {analyze} from "../docs/recognize.js";
import {categories} from "../docs/data.js";
import {characterCount} from "../docs/chinese.js";
import assert from "node:assert/strict";

function evaluate({id, language, sentences}) {
  assert.ok(["zh", "en"].includes(language) && sentences.length);
  const space = language === "zh" ? "" : " ";
  const count = t => language === "zh" ? characterCount(t) : (t.match(/\S+/gu) ?? []).length;
  const text = sentences.map(s => s.text).join(space);
  const {sections, word_count} = analyze(text, {mode: "abstract"}, categories);
  assert.equal(word_count, count(text), id + " total");
  let offset = 0;
  return sentences.map((s, i) => {
    const start = offset, end = start + s.text.length;
    offset = end + space.length;
    const key = id + "-" + (i + 1);
    const sectionsHere = sections.filter(p => p.end > start && p.start < end);
    const spans = sectionsHere.map(p => ({start: Math.max(start, p.start), end: Math.min(end, p.end),
      role: p.category, basis: p.basis, level: p.confidence}));
    const size = count(s.text);
    if (s.words != null) assert.equal(size, s.words, key + " size");
    assert.equal(spans.reduce((sum, p) => sum + count(text.slice(p.start, p.end)), 0), size, key + " split");
    const cuts = spans.slice(1).map(p => p.start);
    const marked = [];
    let pos = start, amount = 0, right = 0, known = 0;
    for (const part of s.parts ?? [s]) {
      assert.ok((part.role in categories && part.role !== "UNASSIGNED") || part.role === "OTHER", key);
      while (pos < end && /\s/u.test(text[pos])) pos++;
      assert.ok(text.startsWith(part.text, pos) && part.text.length, key + " reference offset");
      const stop = pos + part.text.length;
      if (pos > start) marked.push(pos);
      if (part.role !== "OTHER") {
        amount += count(part.text);
        for (const p of spans) {
          const n = count(text.slice(Math.max(p.start, pos), Math.min(p.end, stop)));
          if (p.role === part.role) right += n;
          if (p.role !== "UNASSIGNED") known += n;
        }
      }
      pos = stop;
    }
    assert.equal(pos, end, key + " reference end");
    assert.ok(s.role in categories || s.role === "OTHER", key);
    const roles = new Set(spans.map(p => p.role));
    const exact = s.role === "OTHER" ? null : roles.size === 1 && roles.has(s.role);
    return {id, language, sentence: i + 1, role: s.role, exact,
      reference: (s.parts ?? [s]).map(p => p.role),
      predictions: spans.map(p => [p.role, p.basis, p.level]), size, amount, right, known,
      marked: marked.length, cuts: cuts.length, hits: marked.filter(c => cuts.includes(c)).length,
      functionalMatch: amount > 0 ? right === amount : null,
      aligned: sectionsHere[0].start === start && sectionsHere.at(-1).end === end};
  });
}

function summary(rows) {
  const sum = k => rows.reduce((total, r) => total + r[k], 0);
  const scored = rows.filter(r => r.exact !== null);
  const n = scored.length, correct = scored.filter(r => r.exact).length;
  const recall = scored.filter(r => r.role === "CONCLUSIONS");
  return {n, correct, accuracy: n ? +(100 * correct / n).toFixed(1) : null,
    missed: scored.filter(r => !r.known).length,
    functionalMatches: rows.filter(r => r.functionalMatch).length,
    conclusion: [recall.filter(r => r.exact).length, recall.length],
    boundaries: [sum("hits"), sum("marked"), sum("cuts")],
    matched: sum("right"), amount: sum("amount"), known: sum("known"),
    unaligned: rows.filter(r => !r.aligned).length};
}

const files = process.argv.slice(2);
assert.ok(files.length, "node tools/evaluate.mjs <references.json> ...");
const rows = files.flatMap(file => JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, "")).flatMap(evaluate));
// Do not pool Chinese characters and English whitespace tokens into a length score.
const {matched, amount, known, ...all} = summary(rows);
console.log(JSON.stringify({all, zh: summary(rows.filter(r => r.language === "zh")),
  en: summary(rows.filter(r => r.language === "en")), rows}));
