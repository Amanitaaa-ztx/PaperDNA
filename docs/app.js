import {modes} from "./modes.js";
import {spans} from "./parser.js";
import {analyze, annotateSections} from "./recognize.js";
import {canMerge, splitPoint} from "./boundaries.js";
import {hasHan} from "./chinese.js";
import {continues, review, summarize} from "./review.js";
import {buildSVG, buildReport} from "./export.js";

const byId = id => document.getElementById(id);
const editor = byId("editor");
const title = byId("title");
const input = byId("abstract");
const strip = byId("strip");
const rows = byId("rows");
const detail = byId("detail");
const warnings = byId("warnings");
const percent = share => (share * 100).toFixed(1).replace(/\.0$/, "") + "%";
const number = index => String(index).padStart(2, "0");
const split = byId("split");
const sampleLanguage = byId("sample-language");
const sessions = new Map();
let mode, profile, state;

function samples() {
  return sampleLanguage.value === "zh" ? profile.zh : profile;
}

function size(draft) {
  return draft.word_count + " " + draft.countUnit;
}

function newSession() {
  return {text: "", title: "", source: "paste", split: "auto", overrides: new Map(),
    scope: "clause", boundaries: new Map(),
    targets: {}, draft: null, baseline: null, index: 1, preview: true};
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function svgNode(tag, attributes) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

// Geometry uses cumulative boundaries. Overlay separators without inflating short spans.
function drawStrip(svg, {sections}, interactive = false) {
  svg.replaceChildren();
  for (const [position, section] of sections.entries()) {
    const {shape: {start, end}, index, color, description} = section;
    const rect = svgNode("rect", {
      x: start, width: end - start, height: 37, fill: color,
      "fill-opacity": section.basis === "context" ? .55 : 1,
      class: "segment", "data-index": index,
    });
    const tooltip = svgNode("title", {});
    tooltip.textContent = description;
    rect.append(tooltip);
    svg.append(rect);
    if (section.basis === "manual") svg.append(svgNode("line", {
      x1: start, x2: end, y1: 35, y2: 35, stroke: "#172f2c", "stroke-width": 3,
    }));
    if (position && !continues(sections[position - 1], section)) {
      const previous = sections[position - 1].shape;
      svg.append(svgNode("line", {
        x1: start, x2: start, y1: 0, y2: 37, stroke: "white",
        "stroke-width": Math.min(2, (end - start) / 4, (previous.end - previous.start) / 4),
      }));
    }
  }
  if (interactive) svg.append(svgNode("rect", {
    class: "selection", y: 43, height: 4, rx: 2,
    fill: "currentColor", stroke: "currentColor", "vector-effect": "non-scaling-stroke",
  }));
}

function createRow(section) {
  const row = document.createElement("tr");
  row.dataset.index = section.index;
  row.style.setProperty("--category", section.color);
  const heading = document.createElement("th");
  heading.scope = "row";
  const radio = document.createElement("input");
  radio.type = "radio";
  radio.name = "section";
  radio.value = section.index;
  radio.className = "sr-only";
  radio.setAttribute("aria-label", section.description);
  const label = document.createElement("label");
  label.append(radio, element("span", number(section.index), "number"), section.name);
  heading.append(label);
  const source = element("td", "", "source");
  if (section.basis === "context") {
    source.append("推断", confidenceTag(section.confidence));
  } else if (section.basis === "heuristic") {
    source.append("自动", confidenceTag(section.confidence));
  } else if (section.basis === "manual") {
    source.append(element("span", "手动标注", "edited"));
  } else if (section.label) {
    source.append(element("span", section.label, "original-label"));
  } else {
    source.textContent = section.reason === "conflict" ? "线索冲突" : "待标注";
  }
  row.append(heading, source,
    element("td", section.words), element("td", section.percentage));
  return row;
}

function confidenceTag(value) {
  const tag = element("span", value, "confidence");
  tag.dataset.level = value;
  tag.title = "置信度" + value + "，仅表示语言规则的支持程度";
  return tag;
}

function showBasis(section) {
  const {text, original, candidates = [], reason, confidence} = section;
  const manual = section.basis === "manual";
  const basis = byId("basis");
  const body = byId("body");
  body.lang = hasHan(text) ? "zh-CN" : "en";
  const heading = element("div", "", "basis-head");
  basis.replaceChildren(heading);
  if (manual) heading.append(element("strong", "手动标注"), "原分类为" + profile.categories[original].name);
  if (confidence) {
    const source = section.context ? "上下文推断" : "自动识别";
    heading.append((manual ? "原" : "") + source + " · 置信度", confidenceTag(confidence));
    if (section.context) {
      const {indices, reason} = section.context;
      const references = element("p", reason + "。参考分区 ", "references");
      for (const index of indices) {
        const link = element("button", number(index));
        link.type = "button";
        link.addEventListener("click", () => select(index));
        references.append(link);
      }
      basis.append(references);
    }
  } else if (section.originalBasis === "Label") {
    heading.append("原始标签 (Label)");
  } else if (!manual) {
    const message = section.label ? "未知标签，保留原文供核对" :
      reason === "conflict" ? "多类线索冲突，请核对写作功能" :
      reason === "weak" ? "语言线索不足，请手动标注" : "无已知标签 (unassigned)";
    heading.append(message);
  }

  const highlights = [];
  for (const {at, reason} of section.softBoundaries ?? []) {
    const offset = at - section.start;
    if (splitPoint(section, offset, state.draft.countUnit) !== at) continue;
    const note = element("p", reason + "，暂保留整句。", "references");
    const locate = element("button", "查看建议分界");
    locate.type = "button";
    locate.setAttribute("aria-haspopup", "dialog");
    locate.addEventListener("click", () => editBoundary(offset));
    note.append(locate);
    basis.append(note);
  }
  for (const [i, candidate] of candidates.entries()) {
    if (i && candidate.score < 3) continue;
    const clues = candidate.signals.slice(0, 2);
    const details = clues.map(s => "“" + s.quote + "”" + s.reason);
    if (candidate.position) details.push(candidate.position);
    const name = profile.categories[candidate.category].name;
    const label = i || !confidence ? name + "线索 · " : "";
    basis.append(element("p", label + details.join("，") + "。"));
    highlights.push(...clues);
  }
  // Preserve the exact manuscript, including repeated phrases and HTML-like text.
  body.replaceChildren();
  let cursor = 0;
  for (const {at, quote} of highlights.sort((a, b) => a.at - b.at)) {
    const end = at + quote.length;
    if (end <= cursor) continue;
    body.append(text.slice(cursor, at), element("mark", text.slice(Math.max(cursor, at), end)));
    cursor = end;
  }
  body.append(text.slice(cursor));
  body.scrollTop = 0;
  if (!section.sentence || section.label || state.scope === "clause") return;
  // A larger reading window never changes the target of a manual correction.
  const neighbours = state.draft.sections.filter(s => s[state.scope] === section[state.scope]);
  const current = element("span", "", "current");
  current.append(...body.childNodes);
  let last = neighbours[0].start;
  for (const item of neighbours) {
    body.append((state.preview ? samples().unlabelled.text : state.text).slice(last, item.start));
    if (item.index === section.index) body.append(current);
    else {
      // Native buttons wrap as separate boxes, breaking the flow of prose.
      const link = element("span", item.text, "nearby");
      link.setAttribute("role", "button");
      link.tabIndex = 0;
      link.title = item.description;
      link.style.setProperty("--tint", item.color);
      link.addEventListener("click", () => select(item.index));
      link.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        select(item.index);
        rows.querySelector("input:checked").focus({preventScroll: true});
      });
      body.append(link);
    }
    last = item.end;
  }
  body.scrollTop = current.getBoundingClientRect().top - body.getBoundingClientRect().top - 48;
}

function select(index) {
  const sections = state.draft.sections;
  const section = sections[index - 1];
  if (!section) return;
  rows.querySelector(".active")?.classList.remove("active");
  state.index = index;
  const row = rows.children[index - 1];
  row.querySelector("input").checked = true;
  row.classList.add("active");

  const marker = strip.querySelector(".selection");
  marker.setAttribute("x", section.shape.start);
  marker.setAttribute("width", section.shape.end - section.shape.start);
  detail.style.setProperty("--category", section.color);
  byId("section-title").textContent = number(index) + " " + section.name;
  byId("section-label").textContent = section.label ?? (section.sentence
    ? "第 " + section.paragraph + " 段 · 全文第 " + section.sentence + " 句" : "无标签");
  byId("section-stats").textContent = section.words + " " + state.draft.countUnit + " · " + section.percentage;
  showBasis(section);
  byId("category").value = section.category;
  byId("confirm").hidden = !["heuristic", "context"].includes(section.basis);
  byId("reading-tools").hidden = !section.sentence || !!section.label;
  byId("boundary-reset").hidden = !state.boundaries.size;
  for (const button of byId("scope").children) {
    button.setAttribute("aria-pressed", button.dataset.scope === state.scope);
  }
  byId("revert").hidden = section.basis !== "manual";
  byId("previous").disabled = index === 1;
  byId("following").disabled = index === sections.length;

  // Only scroll inside the list. Keep the paper and reading pane stationary.
  const viewport = rows.closest(".table-wrap");
  const box = row.getBoundingClientRect();
  const top = viewport.querySelector("thead").getBoundingClientRect().bottom;
  const bottom = viewport.getBoundingClientRect().bottom;
  if (box.top < top) viewport.scrollTop -= top - box.top;
  else if (box.bottom > bottom) viewport.scrollTop += box.bottom - bottom;
}

function reset(heading, message) {
  state.index = 1;
  state.draft = null;
  for (const id of ["result", "totals", "demo-tag", "warnings", "audit"]) byId(id).hidden = true;
  for (const id of ["paper-title", "section-title", "section-label", "section-stats",
    "body", "basis", "words", "count-unit", "count", "rows", "strip", "warnings", "summary",
    "suggestions"]) byId(id).replaceChildren();
  byId("empty").hidden = false;
  byId("empty-title").textContent = heading;
  byId("empty-text").textContent = message;
  byId("status").textContent = heading + "。" + message;
  showBaseline();
}

function clearError() {
  input.removeAttribute("aria-invalid");
  byId("input-error").hidden = true;
}

function generate(initial = false, focusAt = null) {
  const {text, title: paperTitle} = state.preview ? samples().unlabelled : state;
  const paper = analyze(text, {mode, split: state.split, title: paperTitle, context: false,
    boundaries: state.boundaries,
    source: state.preview ? "sample_text" : state.source}, profile.categories);
  if (!paper.sections.length) {
    reset("没有可统计的正文", "请在标签后填写正文。");
    input.setAttribute("aria-invalid", "true");
    byId("input-error").hidden = false;
    input.focus();
    return;
  }
  clearError();
  const previous = state.overrides;
  state.overrides = new Map();
  const layout = spans(paper);
  for (const [i, section] of paper.sections.entries()) {
    section.shape = layout[i];
    section.percentage = percent(layout[i].share);
    const saved = previous.get(section.index);
    if (saved && saved.label === section.label && saved.text === section.text) {
      state.overrides.set(section.index, saved);
    }
  }
  state.draft = {...paper, direct: paper.sections, mode, categories: profile.categories};
  state.index = paper.sections.find(s => focusAt != null && s.start <= focusAt && focusAt < s.end)?.index ?? 1;
  render();
  if (!initial) {
    const reader = byId("reader");
    reader.focus({preventScroll: true});
    if (reader.getBoundingClientRect().bottom > window.innerHeight) reader.scrollIntoView({block: "start"});
  }
}

function render() {
  const draft = state.draft;
  draft.sections = annotateSections(draft.direct, state.overrides).map(s => ({...s}));
  const {sections, categories, countUnit} = draft;
  for (const s of sections) {
    const {name, color} = categories[s.category];
    s.name = name;
    s.color = color;
    s.originalBasis ??= s.basis;
    const origin = s.basis === "heuristic" ? " · 自动识别，置信度" + s.confidence
      : s.basis === "context" ? " · 上下文推断，置信度" + s.confidence
      : s.basis === "manual" ? " · 手动标注" : "";
    s.description = number(s.index) + " " + name + " · " + s.words + " " + countUnit + " · " + s.percentage + origin;
  }
  draft.totals = summarize(sections).map(group => ({...group, name: categories[group.category].name}));
  draft.targets = state.targets;
  draft.suggestions = review(mode, sections, categories, state.targets, countUnit);
  byId("paper-title").textContent = draft.title;
  byId("paper-title").lang = hasHan(draft.title) ? "zh-CN" : "en";
  byId("words").textContent = draft.word_count;
  byId("count-unit").textContent = countUnit;
  byId("measure").textContent = countUnit + "数";
  byId("totals").title = countUnit === "字"
    ? "汉字逐字计数，英文单词与数字各计一字，忽略标点和空白"
    : "英文正文按空白分词";
  byId("count").textContent = sections.length;
  const granular = sections.some(s => s.sentence && !s.label);
  byId("unit").textContent = granular ? "项" : profile.unit;
  byId("row-kind").textContent = granular ? "分区" : profile.heading;
  const key = [];
  if (sections.some(s => s.basis === "context")) key.push("浅色为上下文推断");
  if (state.overrides.size) key.push("下划线为手动标注");
  byId("strip-key").hidden = !key.length;
  byId("strip-key").textContent = key.join(" · ");
  byId("demo-tag").hidden = draft.source !== "sample_text";
  byId("empty").hidden = true;
  byId("totals").hidden = byId("result").hidden = byId("audit").hidden = false;
  drawStrip(strip, draft, true);
  const list = document.createDocumentFragment();
  for (const section of sections) list.append(createRow(section));
  rows.replaceChildren(list);
  // Classification warnings reflect the current annotations, not stale parser output.
  warnings.replaceChildren();
  for (const msg of draft.warnings) {
    if (msg.includes("已跳过")) warnings.append(element("li", msg));
  }
  const unknown = sections.filter(s => s.category === "UNASSIGNED");
  if (unknown.length) {
    const labels = [...new Set(unknown.map(s => s.label).filter(Boolean))];
    const example = labels.length ? "（" + labels.slice(0, 3).join("、") + "）" : "";
    warnings.append(element("li", unknown.length + " 处未分类" + example + "，请选中后手动标注。"));
  }
  warnings.hidden = !warnings.childElementCount;
  select(state.index);
  showBaseline();
  showReview();
  byId("status").textContent = "共 " + size(draft) + "，" + sections.length + " " + byId("unit").textContent +
    "，" + draft.suggestions.length + " 条建议。";
}

function annotate(category, revert = false) {
  if (state.preview) loadExample();
  const section = state.draft.sections[state.index - 1];
  if (revert) state.overrides.delete(state.index);
  else state.overrides.set(state.index, {category, text: section.text, label: section.label});
  render();
}

function loadExample(sample = samples().unlabelled) {
  state.preview = false;
  state.source = "sample_text";
  input.value = state.text = sample.text;
  title.value = state.title = sample.title;
}

function locate(index) {
  select(index);
  const section = state.draft.sections[index - 1];
  if (state.preview) loadExample();
  input.focus({preventScroll: true});
  input.setSelectionRange(section.start, section.end);
  input.scrollIntoView({block: "nearest"});
}

function showBaseline() {
  const saved = state.baseline;
  byId("saved").hidden = !saved;
  byId("saved-name").textContent = saved ? "已暂存初稿 · " + size(saved) + "，改稿后重新审核即可对比" : "";
  byId("pin").hidden = !!saved;
  byId("comparison").hidden = !saved;
  if (!saved || !state.draft) {
    for (const id of ["before", "after", "before-strip", "after-strip"]) byId(id).replaceChildren();
    return;
  }
  byId("before").textContent = "初稿 · " + size(saved) + " · " + saved.title;
  byId("after").textContent = "当前稿 · " + size(state.draft) + " · " + state.draft.title;
  byId("unit-change").hidden = saved.countUnit === state.draft.countUnit;
  drawStrip(byId("before-strip"), saved);
  drawStrip(byId("after-strip"), state.draft);
}

function showReview() {
  const {suggestions, totals, categories} = state.draft;
  byId("review-count").textContent = "查看建议 (" + suggestions.length + ")";
  const targetCount = Object.keys(state.targets).length;
  byId("target-title").textContent = targetCount ? "篇幅目标 (" + targetCount + ")" : "设置篇幅目标";
  const notes = byId("suggestions");
  notes.replaceChildren();
  if (!suggestions.length) notes.append(element("p", "当前规则暂无提示，请对照写作要求核对原文。"));
  for (const item of suggestions) {
    const note = element("article", "", "note-item " + item.kind);
    note.append(element("h3", item.title), element("p", item.message));
    if (item.indices.length) {
      const links = element("div", "", "locations");
      for (const index of item.indices) {
        const button = element("button", number(index) + " " + state.draft.sections[index - 1].name);
        button.dataset.index = index;
        links.append(button);
      }
      note.append(links);
    }
    notes.append(note);
  }
  const baseline = state.baseline;
  byId("summary-title").textContent = baseline ? "初稿与当前稿" : "类别汇总";
  const summary = byId("summary");
  summary.replaceChildren();
  const line = (...cells) => {
    const row = element("div", "", "metric");
    for (const text of cells) row.append(element("span", text));
    summary.append(row);
    return row;
  };
  summary.classList.toggle("paired", !!baseline);
  if (baseline) line("类别", "初稿", "当前稿", "变化（百分点）");
  else line("类别", state.draft.countUnit + "数", "占比", "自定目标");
  const base = baseline?.totals ?? [];
  for (const [key, category] of Object.entries(categories)) {
    const a = base.find(g => g.category === key);
    const b = totals.find(g => g.category === key);
    const target = state.targets[key];
    if (!a && !b && !target) continue;
    const change = Number((((b?.share ?? 0) - (a?.share ?? 0)) * 100).toFixed(1));
    const range = target ? (target.min ?? 0) + "–" + (target.max ?? 100) + "%" : "—";
    const row = baseline ? line(category.name, a ? percent(a.share) : "未标出",
      b ? percent(b.share) : "未标出", (change > 0 ? "+" : "") + change)
      : line(category.name, b?.words ?? 0, b ? percent(b.share) : "未标出", range);
    row.style.setProperty("--category", category.color);
    if (target && baseline) row.firstChild.append(element("small", "目标 " + range));
  }
}

function openTargets() {
  const grid = byId("ranges");
  grid.replaceChildren();
  for (const heading of ["分类", "最低 (%)", "最高 (%)"]) grid.append(element("span", heading));
  for (const [key, info] of Object.entries(profile.categories)) {
    if (key === "UNASSIGNED") continue;
    grid.append(element("strong", info.name));
    for (const bound of ["min", "max"]) {
      const field = document.createElement("input");
      field.type = "number";
      field.name = key + "-" + bound;
      field.min = "0";
      field.max = "100";
      field.step = "0.1";
      field.placeholder = "不限";
      field.setAttribute("aria-label", info.name + (bound === "min" ? "最低" : "最高") + "占比");
      field.value = state.targets[key]?.[bound] ?? "";
      grid.append(field);
    }
  }
  byId("target-error").hidden = true;
  byId("settings").showModal();
}

function applyTargets(event) {
  event.preventDefault();
  const bounds = {};
  const values = new FormData(event.target);
  let totalMin = 0;
  let error = "";
  for (const [key, info] of Object.entries(profile.categories)) {
    const lower = values.get(key + "-min"), upper = values.get(key + "-max");
    if (!lower && !upper) continue;
    const min = lower ? Number(lower) : null;
    const max = upper ? Number(upper) : null;
    if (min != null && max != null && min > max) {
      error = info.name + "的最低占比不能高于最高占比。";
      break;
    }
    totalMin += Math.round((min ?? 0) * 10);
    bounds[key] = {min, max};
  }
  if (totalMin > 1000) error = "各类的最低占比合计不能超过 100%。";
  if (error) {
    byId("target-error").textContent = error;
    byId("target-error").hidden = false;
    return;
  }
  state.targets = bounds;
  byId("settings").close();
  render();
}

function switchMode(next) {
  mode = next;
  profile = modes[mode];
  if (!sessions.has(mode)) sessions.set(mode, newSession());
  state = sessions.get(mode);
  for (const button of byId("modes").children) button.setAttribute("aria-pressed", button.dataset.mode === mode);
  title.value = state.title;
  input.value = state.text;
  title.placeholder = "留空显示「" + profile.name + " A」";
  input.placeholder = profile.placeholder;
  byId("input-label").textContent = profile.name + "正文";
  byId("row-kind").textContent = profile.heading;
  byId("unit").textContent = profile.unit;
  split.replaceChildren(new Option(profile.auto, "auto"));
  if (mode === "abstract") {
    split.add(new Option("按标签分段", "labels"));
  }
  if (mode !== "paper") split.add(new Option("按句切分", "sentences"));
  split.add(new Option("逐行分区", "lines"));
  split.value = state.split;
  updateHint();
  byId("category").replaceChildren();
  byId("labels").replaceChildren();
  for (const [key, info] of Object.entries(profile.categories)) {
    byId("category").add(new Option(info.name, key));
    if (key !== "UNASSIGNED") {
      byId("labels").append(element("dt", info.name), element("dd", [key, ...info.aliases].join(" / ")));
    }
  }
  clearError();
  if (state.preview) generate(true);
  else if (state.draft) render();
  else reset("等待审核", "输入正文后点击「审核结构」。");
}

function updateHint() {
  byId("compound").hidden = mode !== "abstract" || state.split !== "auto";
  byId("hint").textContent = state.split === "lines"
    ? "每个非空行单独分区。行首可以写「标签: 正文」。"
    : state.split === "labels" ? "只按原始标签分类，无标签内容保留为未分类。"
    : state.split === "sentences" ? "保留整句，关闭上下文推断。行首标签适用于该行各句。" : profile.hint;
}

function download(svg) {
  if (!state.draft) return;
  const build = svg ? buildSVG : buildReport;
  const content = build(state.draft, state.baseline);
  const type = (svg ? "image/svg+xml" : "text/plain") + ";charset=utf-8";
  const link = document.createElement("a");
  link.download = (state.baseline ? "paperdna-comparison" : "paperdna") + (svg ? ".svg" : ".txt");
  link.href = URL.createObjectURL(new Blob([content], {type}));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  byId("downloads").close();
}

editor.addEventListener("submit", event => {
  event.preventDefault();
  state.preview = false;
  generate();
});
editor.addEventListener("input", event => {
  if (event.target === split || event.target === sampleLanguage) return;
  state.preview = false;
  state.source = "paste";
  if (state.text !== input.value) state.boundaries.clear();
  state.title = title.value;
  state.text = input.value;
  if (state.draft || input.hasAttribute("aria-invalid")) {
    clearError();
    reset("等待审核", "点击「审核结构」查看当前文稿。");
  }
});
split.addEventListener("change", () => {
  state.split = split.value;
  state.boundaries.clear();
  state.scope = "clause";
  state.overrides.clear();
  updateHint();
  if (state.preview || state.text.trim()) generate(true);
});
byId("modes").addEventListener("click", event => {
  if (event.target.dataset.mode) switchMode(event.target.dataset.mode);
});
byId("clear").addEventListener("click", () => {
  sessions.set(mode, {...newSession(), targets: state.targets, preview: false});
  switchMode(mode);
  input.focus();
});
function useSample(sample) {
  state.split = split.value = "auto";
  state.boundaries.clear();
  state.scope = "clause";
  updateHint();
  state.overrides.clear();
  loadExample(sample);
  generate();
}
sampleLanguage.addEventListener("change", () => {
  if (state.preview) generate(true);
});
byId("example").addEventListener("click", () => useSample(samples().sample));
byId("smart-example").addEventListener("click", () => useSample(samples().unlabelled));
byId("compound").addEventListener("click", () => useSample(sampleLanguage.value === "zh" ? {
  title: "睡眠质量与学习效率",
  text: "为探讨睡眠质量对学习效率的影响，本研究采用问卷调查法，对来自三所学校的300名学生进行调查。结果显示，睡眠质量与学习效率呈显著正相关，其中高中生群体的相关性更强。因此，改善睡眠质量可能有助于提高学习效率。",
} : {
  title: "Practice and recall",
  text: "To assess the effect of practice on recall, we recruited 120 students. We used a recall test. Scores increased by 12%, whereas the other group showed little change. These findings suggest that practice may help students recall images.",
}));

byId("scope").addEventListener("click", event => {
  if (!event.target.dataset.scope) return;
  state.scope = event.target.dataset.scope;
  select(state.index);
});

const cutText = byId("cut-text");
const boundary = byId("boundary");
function pendingCut() {
  if (!boundary.open || cutText.selectionStart !== cutText.selectionEnd) return null;
  return splitPoint(state.draft.sections[state.index - 1], cutText.selectionStart, state.draft.countUnit);
}
function updateCut() {
  if (!boundary.open) return;
  const valid = pendingCut() != null;
  byId("cut").disabled = !valid;
  byId("cut-hint").textContent = valid ? "将在光标位置拆成两个分区。" : "请在两个有效字词之间单击，保留完整的单词和数字。";
}
function editBoundary(offset) {
  if (state.preview) loadExample();
  const {sections} = state.draft;
  const selected = sections[state.index - 1], next = sections[state.index];
  cutText.value = selected.text;
  byId("join").hidden = byId("next-text").hidden = !canMerge(selected, next);
  byId("next-text").textContent = canMerge(selected, next) ? "下一项　" + next.text : "";
  boundary.showModal();
  cutText.focus();
  cutText.setSelectionRange(offset, offset);
  updateCut();
}
byId("boundary-edit").addEventListener("click", () => editBoundary(0));
for (const event of ["selectionchange", "click", "keyup", "select"]) cutText.addEventListener(event, updateCut);
boundary.addEventListener("close", () => {
  cutText.value = "";
  byId("next-text").textContent = "";
});
function changeBoundary(point, add) {
  const {sections} = state.draft;
  if (boundary.open) boundary.close();
  if (point == null) state.boundaries.clear();
  else state.boundaries.set(point, add);
  // Only this operation renumbers unchanged annotations. Edits to the actual
  // manuscript still require a matching index, label and text.
  const saved = new Map(sections.filter(s => s.basis === "manual").map(s => [s.start, state.overrides.get(s.index)]));
  const at = sections[state.index - 1].start;
  state.overrides.clear();
  generate(true, at);
  for (const s of state.draft.sections) {
    const entry = saved.get(s.start);
    if (entry?.text === s.text && entry.label === s.label) state.overrides.set(s.index, entry);
  }
  if (state.overrides.size) render();
}
byId("cut").addEventListener("click", () => {
  const point = pendingCut();
  if (point != null) changeBoundary(point, true);
});
byId("join").addEventListener("click", () => {
  const {sections} = state.draft;
  if (canMerge(sections[state.index - 1], sections[state.index])) changeBoundary(sections[state.index].start, false);
});
byId("boundary-reset").addEventListener("click", () => changeBoundary(null));

rows.addEventListener("change", event => select(Number(event.target.value)));
rows.addEventListener("click", event => {
  const row = event.target.closest("tr");
  if (row && !event.target.closest("label")) select(Number(row.dataset.index));
});
strip.addEventListener("click", event => {
  const segment = event.target.closest(".segment");
  if (segment) select(Number(segment.dataset.index));
});
byId("previous").addEventListener("click", () => select(state.index - 1));
byId("following").addEventListener("click", () => select(state.index + 1));
byId("category").addEventListener("change", event => annotate(event.target.value));
byId("confirm").addEventListener("click", () => annotate(byId("category").value));
byId("revert").addEventListener("click", () => annotate(state.draft.sections[state.index - 1].original, true));
byId("locate").addEventListener("click", () => locate(state.index));
byId("suggestions").addEventListener("click", event => {
  if (event.target.dataset.index) locate(Number(event.target.dataset.index));
});
byId("pin").addEventListener("click", () => {
  if (state.preview) loadExample();
  const {title, word_count, countUnit, totals, sections, categories} = state.draft;
  // Keep only statistics and the title for comparison, never a copy of the old body.
  state.baseline = {mode, title, word_count, countUnit, totals, categories,
    sections: sections.map(({index, shape, words, name, color, category, percentage, description, basis, confidence, sentence, paragraph, label}) =>
      ({index, shape, words, name, color, category, percentage, description, basis, confidence, sentence, paragraph, hasLabel: !!label}))};
  showBaseline();
  showReview();
  byId("status").textContent = "已暂存初稿。修改正文并重新审核即可对比。";
});
byId("forget").addEventListener("click", () => {
  state.baseline = null;
  showBaseline();
  if (state.draft) showReview();
});
byId("targets").addEventListener("click", openTargets);
byId("target-form").addEventListener("submit", applyTargets);
byId("unset").addEventListener("click", () => {
  for (const field of byId("ranges").querySelectorAll("input")) field.value = "";
  byId("target-error").hidden = true;
});
byId("export").addEventListener("click", () => byId("downloads").showModal());
byId("report").addEventListener("click", () => download(false));
byId("svg-export").addEventListener("click", () => download(true));
byId("guide-open").addEventListener("click", () => byId("guide").showModal());
byId("guide-close").addEventListener("click", () => byId("guide").close());
for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}

byId("generate").disabled = false;
switchMode("abstract");
