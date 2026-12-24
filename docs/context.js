// All neighbours come from the same immutable pass. A suggestion can become
// a source only after the writer explicitly confirms it.
const continuation = /^(?:其中|与此同时|同时|此外|另外|分别|相比之下|而|其[一二三四五]|例如|具体而言|同样|进一步|[①-⑳]|[（(]?(?:\d+|[ivx]+)[）)、.]|(?:moreover|additionally|furthermore|similarly|meanwhile|respectively|in contrast|in particular|for example|at the same time|on the other hand)\b)/iu;
const shift = /^(?:然而|但是|不过|尽管|相反|因此|由此|综上|总之|局限|(?:however|nevertheless|yet|although|therefore|thus|in summary|in conclusion|limitations?)\b)/iu;
const stopRoles = new Set(["TRANSITION", "SUMMARY", "OTHER"]);
// A new quantitative statement can introduce a result without a reporting
// verb. A sample size, by contrast, can belong to a description of methods.
const measurement = /\d+(?:[.．]\d+)?\s*(?:[%％℃]|毫秒|秒|分钟|千米|公里|平方米|厘米|公斤|(?:ms|cm|mm|km|m|kg|mg|ml|hz|seconds?|minutes?)\d?\b)/iu;

function neighbour(sections, i, step) {
  const current = sections[i];
  for (let distance = 1; distance <= 3; distance++) {
    const s = sections[i + step * distance];
    if (!s || s.paragraph !== current.paragraph || s.label ||
        Math.abs(s.sentence - current.sentence) > 2) break;
    if (s.basis === "manual" || s.basis === "heuristic") {
      if (s.category === "UNASSIGNED" || stopRoles.has(s.category) ||
          (s.basis !== "manual" && s.confidence === "低")) break;
      return {s, distance, same: s.sentence === current.sentence,
        strong: s.basis === "manual" || s.confidence === "高"};
    }
    if (s.reason === "conflict" || shift.test(s.text)) break;
  }
  return null;
}

function suggest(s, left, right) {
  const clue = s.candidates?.[0];
  const link = continuation.test(s.text);
  const agrees = left && right && left.s.category === right.s.category;
  const matches = n => n && clue?.category === n.s.category;
  const make = (sources, reason, confidence = "低") => ({
    ...s, basis: "context", reason: "context", confidence, category: sources[0].s.category,
    context: {indices: sources.map(n => n.s.index), reason},
  });
  // Do not let a neighbour silently overrule a local clue for a different role.
  if (clue && !matches(left) && !matches(right)) return s;
  if (!clue && measurement.test(s.text) && !agrees) return s;
  if (agrees) return make([left, right], "前后两处分类一致", "中");
  if (matches(left) || matches(right)) {
    const n = matches(left) ? left : right;
    return make([n], "本处的弱线索与" + (n === left ? "前文" : "后文") + "一致", "中");
  }
  if (left && link) return make([left], "连接词或编号延续前文", left.same ? "中" : "低");
  if (left?.same && left.distance <= 2) return make([left], "沿用同一句中前面的分类");
  if (right?.same && right.distance === 1 && !link) {
    return make([right], "参考同一句中紧接的分类");
  }
  // A single gap between two reliable, different labels favours the preceding
  // one. Unbounded runs, leading text and bare paragraph tails stay unassigned.
  if (left?.strong && right?.strong && left.distance === 1 && right.distance === 1) {
    return make([left], "两侧分类不同，暂按上一句标注，请核对转折位置");
  }
  return s;
}

export function inferContext(sections) {
  return sections.map((s, i) => {
    if (!s.sentence || s.label || s.basis !== "unassigned" || s.reason !== "weak" ||
        shift.test(s.text) || /(?:有待进一步|本研究的?局限|仍需验证)/u.test(s.text)) return s;
    return suggest(s, neighbour(sections, i, -1), neighbour(sections, i, 1));
  });
}
