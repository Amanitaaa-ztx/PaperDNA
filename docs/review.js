// Read only the current annotations, counts and positions, never the prose.
export function summarize(sections) {
  const groups = new Map();
  let total = 0;
  for (const {category, words, index} of sections) {
    if (!groups.has(category)) groups.set(category, {category, words: 0, indices: []});
    const group = groups.get(category);
    group.words += words;
    group.indices.push(index);
    total += words;
  }
  if (!total) return [];
  return Array.from(groups.values(), group => ({...group, share: group.words / total}));
}

// Only automatic sentence/clause splits can continue the previous unit. Keep
// explicit headings and author-chosen line boundaries distinct.
function unlabelledUnit(section) {
  return section?.sentence != null && section.paragraph != null &&
    !section.label && !section.hasLabel && section.basis !== "Label";
}

export function continues(previous, section) {
  return unlabelledUnit(previous) && unlabelledUnit(section) &&
    previous.paragraph === section.paragraph && previous.category === section.category;
}

// These are prompts for checking labels and transitions, not required formats.
const methodResult = ["METHODS", "RESULTS", "对照方法与结果", "结果中报告的指标，在方法里能找到对应的测量方式吗？"];
const rules = {
  abstract: {
    unit: "段",
    order: ["BACKGROUND", "OBJECTIVE", "METHODS", "RESULTS", "CONCLUSIONS"],
    lookFor: ["OBJECTIVE", "METHODS", "RESULTS", "CONCLUSIONS"],
    missing: "相关内容是否已合写在其他段落里？请对照摘要格式核对标签。",
    sequence: "读者在这里能看清研究问题、做法和发现的联系吗？",
    repeated: "各段是否对应不同的研究问题？可标明各自的对象或指标。",
    pair: ["RESULTS", "CONCLUSIONS", "核对结论的依据", "结论中的每个判断都能在结果中找到依据吗？"],
    fallback: methodResult,
  },
  paper: {
    unit: "部分",
    order: ["ABSTRACT", "INTRODUCTION", "METHODS", "RESULTS", "DISCUSSION", "CONCLUSIONS"],
    lookFor: ["INTRODUCTION", "METHODS", "RESULTS", "DISCUSSION"],
    missing: "请对照投稿要求，核对是否用了不同的标题或合并了章节。",
    sequence: "如果按研究分组叙述，是否需要在小标题中标明对应的研究？",
    repeated: "核对各部分的小标题能否区分不同的研究步骤或主题。",
    pair: ["RESULTS", "DISCUSSION", "对照结果与讨论", "讨论中的解释对应哪些发现？能否区分直接观察与推测？"],
    fallback: methodResult,
  },
  paragraph: {
    unit: "句",
    order: ["TOPIC", "CLAIM", "EVIDENCE", "EXPLANATION", "SUMMARY"],
    lookFor: ["CLAIM", "EVIDENCE", "EXPLANATION"],
    missing: "如果本段用于论证，核对一句话是否兼有多种功能，或需要补充说明。",
    sequence: "若有意先举例再归纳，读者能否看出这些句子如何衔接？",
    repeated: "逐句核对是否各有新信息，是否需要一句过渡来说明联系。",
    pair: ["CLAIM", "EVIDENCE", "把证据对应到论点", "证据支持论点中的哪一点？必要时可补一句解释。"],
    fallback: ["EVIDENCE", "EXPLANATION", "核对解释的作用", "解释是否说明了这条证据为什么重要？"],
  },
};

function validBound(value) {
  return value == null || (Number.isFinite(value) && value >= 0 && value <= 100);
}

/** Return at most one prompt per structural rule, plus each unmet personal target. */
export function review(mode, sections, categories, targets = {}, countUnit = "词") {
  const groups = summarize(sections);
  if (!groups.length) return [];
  const rule = rules[mode];
  const byCategory = new Map(groups.map(group => [group.category, group]));
  const name = key => categories[key].name;
  const position = index => {
    const unit = sections[index - 1].sentence == null ? rule.unit : "项";
    return `第 ${String(index).padStart(2, "0")} ${unit}`;
  };
  const notes = [];
  const add = (title, message, indices, kind = "check") => {
    notes.push({title, message, indices, kind});
  };

  const unknown = byCategory.get("UNASSIGNED");
  if (unknown) {
    const {indices} = unknown;
    const where = indices.length === 1 ? position(indices[0]) : `共有 ${indices.length} 处`;
    const conflicts = sections.filter(s =>
      s.category === "UNASSIGNED" && s.basis !== "manual" && s.reason === "conflict").length;
    const detail = conflicts ? `其中 ${conflicts} 处存在多类线索冲突。` : "";
    add("先核对未分类内容", `${where}尚未分类。${detail}请对照原文手动标注，再核对结构和占比。`, indices);
    if (groups.length === 1) return notes;
  }

  const uncertain = sections.filter(s => s.basis === "heuristic" && s.confidence === "低");
  if (uncertain.length) {
    add("核对低置信度分类", "有 " + uncertain.length + " 处自动分类的线索较弱或存在其他可能。请对照原文确认或修改分类。",
      uncertain.map(s => s.index));
  }
  const inferred = sections.filter(s => s.basis === "context");
  if (inferred.length) {
    const low = inferred.filter(s => s.confidence === "低").length;
    const detail = low ? `其中 ${low} 处为低置信度。` : "";
    add("核对上下文推断", `有 ${inferred.length} 处根据相邻内容推断分类。${detail}请结合前后文确认或修改分类。`,
      inferred.map(s => s.index));
  }

  const total = groups.reduce((sum, group) => sum + group.words, 0);
  const missingTargets = new Set();
  for (const [key, bounds] of Object.entries(targets)) {
    if (!Object.hasOwn(categories, key) || !bounds) continue;
    const {min, max} = bounds;
    if (!validBound(min) || !validBound(max) || (min != null && max != null && min > max)) continue;
    const group = byCategory.get(key);
    // Multiply the integer count first. A displayed 33.3% may exceed a 33.3% cap.
    const actual = 100 * (group?.words ?? 0) / total;
    const low = min != null && actual < min;
    if (!low && (max == null || actual <= max)) continue;
    if (!group) missingTargets.add(key);
    const measured = Number(actual.toFixed(1));
    const rounded = measured === (low ? min : max) ? "，按未四舍五入的比例核对" : "";
    const fact = group ? `共 ${total} ${countUnit}，其中${name(key)}占 ${group.words} ${countUnit}（${measured}%${rounded}）`
      : `未标出「${name(key)}」，当前按 0% 计算`;
    const limit = low ? `下限为 ${min}%` : `上限为 ${max}%`;
    const prompt = low ? "请先核对分类和要点是否完整。" : "可核对是否有重复表述。";
    add(`${name(key)}占比${low ? "低于" : "高于"}目标`, `${fact}。你设定的${limit}。${prompt}`,
      group?.indices ?? []);
  }

  const missing = rule.lookFor.filter(key =>
    Object.hasOwn(categories, key) && !byCategory.has(key) && !missingTargets.has(key));
  if (!unknown && missing.length) {
    add("核对结构标签", `未单独标出${missing.map(name).join("、")}。${rule.missing}`, []);
  }

  // Compare first occurrences so a return to a previous category only prompts once.
  const ordered = groups.filter(group => rule.order.includes(group.category));
  const reversed = ordered.findIndex(({category}, i) => i > 0 &&
    rule.order.indexOf(category) < rule.order.indexOf(ordered[i - 1].category));
  if (reversed > 0) {
    const first = ordered[reversed - 1], next = ordered[reversed];
    const [a, b] = [first.indices[0], next.indices[0]];
    const fact = `${position(a)}首次标出「${name(first.category)}」，${position(b)}才出现「${name(next.category)}」。`;
    add("核对叙述顺序", fact + rule.sequence, [a, b]);
  }

  // Count runs for this check only. Totals, targets and navigation keep every index.
  const startsRun = index => !continues(sections[index - 2], sections[index - 1]);
  const repeated = groups.find(({category, indices}) =>
    !["UNASSIGNED", "OTHER"].includes(category) && indices.some((index, i) => i > 0 && startsRun(index)));
  if (repeated) {
    const {category, indices} = repeated;
    const starts = indices.filter(startsRun);
    const spread = indices.at(-1) - indices[0] + 1 > indices.length;
    const fact = `从${position(starts[0])}到${position(starts.at(-1))}，共标出 ${starts.length} 次。`;
    add(`${name(category)}${spread ? "分散出现" : "连续出现"}`, fact + rule.repeated, starts, "tip");
  }

  for (const [left, right, title, question] of [rule.pair, rule.fallback]) {
    const a = byCategory.get(left)?.indices[0], b = byCategory.get(right)?.indices[0];
    if (a && b && a < b) {
      add(title, `对读${position(a)}和${position(b)}。${question}`, [a, b], "tip");
      break;
    }
  }
  return notes;
}
