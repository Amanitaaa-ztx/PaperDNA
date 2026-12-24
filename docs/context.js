// All neighbours come from the same immutable pass. A suggestion can become
// a source only after the writer explicitly confirms it.
const continuation = /^(?:其中|与此同时|同时|此外|另外|分别|相比之下|而|其[一二三四五]|例如|具体而言|同样|进一步|[①-⑳]|[（(]?(?:\d+|[ivx]+)[）)、.]|(?:moreover|additionally|furthermore|similarly|meanwhile|respectively|in contrast|in particular|for example|at the same time|on the other hand)\b)/iu;
const shift = /^(?:然而|但是|不过|尽管|相反|因此|由此|综上|总之|局限|(?:however|nevertheless|yet|although|therefore|thus|in summary|in conclusion|limitations?)\b)/iu;
const stopRoles = new Set(["TRANSITION", "SUMMARY", "OTHER"]);
const limitation = /(?:有待进一步|本研究的?局限|仍需验证|尚未考虑|未能覆盖|仅限于|样本量较小)|\b(?:is limited to|cannot be generalized|small sample size|limitations? of)\b/iu;
// A new quantitative statement can introduce a result without a reporting
// verb. A sample size, by contrast, can belong to a description of methods.
const measurement = /\d+(?:[.．]\d+)?\s*(?:[%％℃]|毫秒|秒|分钟|千米|公里|平方米|厘米|公斤|(?:ms|cm|mm|km|m|kg|mg|ml|hz|seconds?|minutes?)\d?\b)/iu;

function neighbour(sections, i, step) {
  const current = sections[i];
  for (let distance = 1; distance <= 3; distance++) {
    // The right-hand side owns the boundary. Check it in both directions,
    // even when looking past a gap to reach a more distant source.
    const after = sections[i + step * distance + (step < 0 ? 1 : 0)];
    if (after?.functionStart) break;
    const s = sections[i + step * distance];
    if (!s || s.paragraph !== current.paragraph || s.label ||
        Math.abs(s.sentence - current.sentence) > 2) break;
    if (s.basis === "manual" || s.basis === "heuristic") {
      if (s.category === "UNASSIGNED" || stopRoles.has(s.category) ||
          (s.basis !== "manual" && s.confidence === "低")) break;
      return {s, distance, same: s.sentence === current.sentence,
        strong: s.basis === "manual" || s.confidence === "高"};
    }
    if (s.reason === "conflict" || shift.test(s.text) || limitation.test(s.text)) break;
  }
  return null;
}

function suggest(s, left, right) {
  const clue = s.candidates?.[0];
  const link = continuation.test(s.text);
  const agrees = left && right && left.s.category === right.s.category;
  const matches = n => n && clue?.category === n.s.category;
  const make = (sources, reason, confidence = "低", category = sources[0].s.category) => ({
    ...s, basis: "context", reason: "context", confidence, category,
    context: {indices: sources.map(n => n.s.index), reason},
  });
  if (clue?.category === "CONCLUSIONS" && clue.score === 2 && left?.distance === 1 &&
      left.s.category === "RESULTS" && !measurement.test(s.text)) {
    return make([left], "前项报告结果，本处有概括价值的线索", "低", "CONCLUSIONS");
  }
  // Do not let a neighbour silently overrule a local clue for a different role.
  if (clue && !matches(left) && !matches(right)) return s;
  if (!clue && measurement.test(s.text) && !agrees) return s;
  const adjacent = left?.distance === 1 && right?.distance === 1;
  if (agrees && !adjacent && !clue && !link) return s;
  if (agrees && (adjacent || clue || link)) {
    return make([left, right], adjacent ? "前后两处分类一致" : "两侧分类一致且本处有延续依据", adjacent ? "中" : "低");
  }
  if (matches(left) || matches(right)) {
    const n = matches(left) ? left : right;
    return make([n], "本处的弱线索与" + (n === left ? "前文" : "后文") + "一致", "中");
  }
  if (left && link) return make([left], "连接词或编号延续前文", left.same ? "中" : "低");
  if (left?.same && left.distance === 1) return make([left], "沿用同一句中前面的分类");
  if (right?.same && right.distance === 1 && !link) {
    return make([right], "参考同一句中紧接的分类");
  }
  // A single gap between two reliable, different labels favours the preceding
  // one. Unbounded runs, leading text and bare paragraph tails stay unassigned.
  if (left?.strong && right?.strong && adjacent) {
    return make([left], "两侧分类不同，暂按上一句标注，请核对转折位置");
  }
  return s;
}

export function inferContext(sections) {
  return sections.map((s, i) => {
    if (!s.sentence || s.label || s.basis !== "unassigned" || s.reason !== "weak" ||
        shift.test(s.text) || limitation.test(s.text)) return s;
    return suggest(s, neighbour(sections, i, -1), neighbour(sections, i, 1));
  });
}
