import {categories, sample} from "./data.js";
import {parseText, spans} from "./parser.js";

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
let sections = [];
let selected = 0;
let source = "paste";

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
function drawStrip() {
  for (const [position, section] of sections.entries()) {
    const {start, end, index, color, description} = section;
    const rect = svgNode("rect", {
      x: start, width: end - start, height: 37, fill: color,
      class: "segment", "data-index": index,
    });
    const tooltip = svgNode("title", {});
    tooltip.textContent = description;
    rect.append(tooltip);
    strip.append(rect);
    if (position) {
      const previous = sections[position - 1];
      strip.append(svgNode("line", {
        x1: start, x2: start, y1: 0, y2: 37, stroke: "white",
        "stroke-width": Math.min(2, (end - start) / 4, (previous.end - previous.start) / 4),
      }));
    }
  }
  strip.append(svgNode("rect", {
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
  row.append(heading, element("td", section.label ?? "无标签", "original-label"),
    element("td", section.words), element("td", section.percentage));
  return row;
}

function select(index) {
  const section = sections[index - 1];
  if (!section) return;
  if (selected) rows.children[selected - 1].classList.remove("active");
  selected = index;
  const row = rows.children[index - 1];
  row.querySelector("input").checked = true;
  row.classList.add("active");

  const marker = strip.querySelector(".selection");
  marker.setAttribute("x", section.start);
  marker.setAttribute("width", section.end - section.start);
  detail.style.setProperty("--category", section.color);
  byId("section-title").textContent = number(index) + " " + section.name;
  byId("section-label").textContent = section.label ?? "无标签";
  byId("section-stats").textContent = section.words + " 词 · " + section.percentage;
  byId("body").textContent = section.text;
  byId("basis").textContent = "分类依据 · " + (section.basis === "Label"
    ? "原始标签 (Label)" : "无已知标签 (unassigned)");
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
  selected = 0;
  sections = [];
  for (const id of ["result", "totals", "demo-tag", "warnings"]) byId(id).hidden = true;
  for (const id of ["paper-title", "section-title", "section-label", "section-stats",
    "body", "basis", "words", "count", "rows", "strip", "warnings"]) byId(id).replaceChildren();
  byId("empty").hidden = false;
  byId("empty-title").textContent = heading;
  byId("empty-text").textContent = message;
  byId("status").textContent = heading + "。" + message;
}

function clearError() {
  input.removeAttribute("aria-invalid");
  byId("input-error").hidden = true;
}

function generate(text, paperTitle, origin, initial = false) {
  const paper = parseText(text, {title: paperTitle, source: origin}, categories);
  if (!paper.sections.length) {
    reset("没有可统计的正文", "请在标签后填写摘要正文。");
    input.setAttribute("aria-invalid", "true");
    byId("input-error").hidden = false;
    input.focus();
  } else {
    selected = 0;
    clearError();
    sections = spans(paper).map(span => {
      const section = paper.sections[span.index - 1];
      const {name, color} = categories[section.category];
      const percentage = percent(span.share);
      const description = number(span.index) + " " + name + " · " + section.words + " 词 · " + percentage;
      return {...section, ...span, name, color, percentage, description};
    });
    byId("paper-title").textContent = paper.title;
    byId("words").textContent = paper.word_count;
    byId("count").textContent = sections.length;
    byId("demo-tag").hidden = paper.source !== "sample_text";
    byId("empty").hidden = true;
    byId("totals").hidden = byId("result").hidden = false;
    strip.replaceChildren();
    drawStrip();
    const list = document.createDocumentFragment();
    for (const section of sections) list.append(createRow(section));
    rows.replaceChildren(list);
    select(1);
    byId("status").textContent = "已生成色带，共 " + paper.word_count + " 词，" + sections.length + " 段。";
  }
  // When no sections survived, the empty state already reports the last warning.
  const notices = sections.length ? paper.warnings : paper.warnings.slice(0, -1);
  warnings.replaceChildren();
  for (const message of notices) warnings.append(element("li", message));
  warnings.hidden = !notices.length;
  if (!initial && sections.length) {
    const reader = byId("reader");
    reader.focus({preventScroll: true});
    if (reader.getBoundingClientRect().bottom > window.innerHeight) {
      reader.scrollIntoView({block: "start"});
    }
  }
}

editor.addEventListener("submit", event => {
  event.preventDefault();
  generate(input.value, title.value, source);
});
editor.addEventListener("input", () => {
  source = "paste";
  if (sections.length || input.hasAttribute("aria-invalid")) {
    clearError();
    reset("等待生成", "点击「生成色带」查看当前摘要。");
  }
});
byId("clear").addEventListener("click", () => {
  editor.reset();
  source = "paste";
  clearError();
  reset("等待输入", "粘贴一篇摘要，或使用虚构示例体验。");
  input.focus();
});
byId("example").addEventListener("click", () => {
  input.value = sample.text;
  title.value = sample.title;
  source = "sample_text";
  generate(input.value, title.value, source);
});

rows.addEventListener("change", event => select(Number(event.target.value)));
rows.addEventListener("click", event => {
  const row = event.target.closest("tr");
  if (row && !event.target.closest("label")) select(Number(row.dataset.index));
});
strip.addEventListener("click", event => {
  const segment = event.target.closest(".segment");
  if (segment) select(Number(segment.dataset.index));
});
byId("previous").addEventListener("click", () => select(selected - 1));
byId("following").addEventListener("click", () => select(selected + 1));

for (const [key, info] of Object.entries(categories)) {
  if (key === "UNASSIGNED") continue;
  byId("labels").append(element("dt", info.name), element("dd", [key, ...info.aliases].join(" / ")));
}
byId("guide-open").addEventListener("click", () => byId("guide").showModal());
byId("guide-close").addEventListener("click", () => byId("guide").close());

byId("generate").disabled = false;
generate(sample.text, sample.title, "sample_text", true);
