import {continues} from "./review.js";

// The exported files deliberately omit labels, manuscript text and UI state.
const modes = {abstract: "摘要", paper: "全文", paragraph: "段落"};
const units = {abstract: "段", paper: "部分", paragraph: "句"};
const number = index => String(index).padStart(2, "0");
const decimal = n => n.toFixed(1).replace(/\.0$/, "");
const percent = share => decimal(share * 100) + "%";
const unit = draft => draft.countUnit === "字" ? "字" : "词";
const measure = (draft, amount) => amount + " " + unit(draft);
const partUnit = draft => draft.sections.some(s => s.sentence && !s.label && !s.hasLabel) ? "项" : units[draft.mode];
const count = draft => measure(draft, draft.word_count) + " · " + draft.sections.length + " " + partUnit(draft);
const positions = (indices, draft) => indices?.length ? "第 " + indices.map(number).join("、") + " " + partUnit(draft) : "";
const metric = (draft, section) => measure(draft, section.words) + " · " + section.percentage;
const mixedNotice = "初稿和当前稿的计量单位不同，仅比较占比。";
const sources = {
  Label: "原始标签", heuristic: "自动识别", context: "上下文推断",
  manual: "手动标注", unassigned: "未分类",
};

function attribution(section) {
  const {basis, confidence} = section;
  const source = sources[basis] ?? "";
  if (basis !== "heuristic" && basis !== "context") return source;
  const level = ["高", "中", "低"].includes(confidence) ? " · 置信度" + confidence : "";
  // The explanation may mention the manuscript. Only export numeric references.
  const refs = basis === "context" && section.context?.indices?.filter(Number.isInteger);
  return source + level + (refs?.length ? "（参考第 " + refs.map(number).join("、") + " 项）" : "");
}

function targetRange({min, max}) {
  if (min == null && max == null) return "";
  if (min == null) return "不超过 " + max + "%";
  if (max == null) return "至少 " + min + "%";
  return min + "%–" + max + "%";
}

function breakdown(draft, label) {
  const lines = [
    label + " · " + draft.title, modes[draft.mode] + " · " + count(draft),
    "", "类别分布",
  ];
  for (const total of draft.totals) {
    if (total.words) lines.push([
      total.name ?? draft.categories[total.category].name, measure(draft, total.words),
      percent(total.share), positions(total.indices, draft),
    ].join("  "));
  }
  lines.push("", "逐项明细");
  for (const section of draft.sections) {
    const source = attribution(section);
    lines.push(number(section.index) + "  " + section.name + "  " + metric(draft, section) + (source ? "  " + source : ""));
  }
  return lines;
}

function comparison(current, baseline) {
  const before = new Map(baseline.totals.map(t => [t.category, t]));
  const after = new Map(current.totals.map(t => [t.category, t]));
  const sign = n => (n > 0 ? "+" : "") + n;
  const comparable = unit(current) === unit(baseline);
  const value = t => {
    if (!t?.words) return "未标出";
    return comparable ? measure(current, t.words) + " / " + percent(t.share) : percent(t.share);
  };
  const lines = [
    "修改前后对比（初稿 → 当前稿）",
    comparable
      ? count(baseline) + " → " + count(current) + "（" + measure(current, sign(current.word_count - baseline.word_count)) + "）"
      : mixedNotice,
  ];
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(key), b = after.get(key);
    if (!a?.words && !b?.words) continue;
    const change = Number(decimal(((b?.share ?? 0) - (a?.share ?? 0)) * 100));
    const name = b?.name ?? a?.name ?? (current.categories[key] ?? baseline.categories[key]).name;
    lines.push(name + "  " + value(a) + " → " + value(b) + "（" + sign(change) + " 个百分点）");
  }
  return lines;
}

export function buildReport(current, baseline = null) {
  const lines = ["PaperDNA · 结构审核报告", "", ...breakdown(current, "当前稿")];
  lines.push("", "篇幅目标");
  const targets = [];
  for (const [key, bounds] of Object.entries(current.targets ?? {})) {
    if (!bounds || !current.categories[key]) continue;
    const range = targetRange(bounds);
    if (range) targets.push(current.categories[key].name + "  " + range);
  }
  lines.push(...(targets.length ? targets : ["未设置"]), "", "结构建议");
  if (!current.suggestions.length) lines.push("当前规则未发现需要提示的项目。");
  for (const suggestion of current.suggestions) {
    const where = positions(suggestion.indices, current);
    lines.push("• " + suggestion.title + (where ? "（" + where + "）" : ""), "  " + suggestion.message);
  }
  if (baseline) lines.push("", ...comparison(current, baseline), "", ...breakdown(baseline, "初稿"));
  lines.push("");
  if (unit(current) === "字" || (baseline && unit(baseline) === "字")) {
    lines.push("中文稿每个汉字计 1 字，连续的英文或数字按 1 字计，空白和标点不计。");
  }
  lines.push("本报告依据当前分类和篇幅规则生成，仅供核对写作结构。置信度表示语言规则的支持程度，不代表正确概率。");
  return lines.join("\n") + "\n";
}

const svgNS = "http://www.w3.org/2000/svg";
const font = 'Arial, "Microsoft YaHei", "PingFang SC", sans-serif';
const ink = "#132E2B", muted = "#506460";
const safeColor = color => /^#[0-9a-f]{6}$/i.test(color) ? color : "#89919C";

function add(parent, tag, attrs, value) {
  const node = parent.ownerDocument.createElementNS(svgNS, tag);
  for (const [attr, v] of Object.entries(attrs)) node.setAttribute(attr, v);
  // XML 1.0 cannot serialize NUL, isolated surrogates or most control characters.
  if (value != null) node.textContent = String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]/gu, "�");
  parent.append(node);
  return node;
}

function text(parent, x, y, value, size, fill = ink, weight = 400) {
  return add(parent, "text", {x, y, fill, "font-size": size, "font-weight": weight}, value);
}

// Keep titles intact. Prefer word boundaries and split oversized tokens as needed.
function titleLines(title) {
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = "bold 28px " + font;
  const fits = str => ctx.measureText(str).width <= 930;
  const lines = [];
  let line = "";
  for (const word of title.split(/(?<=\s)/u)) {
    if (line && !fits(line + word)) {
      lines.push(line);
      line = "";
    }
    if (fits(word)) {
      line += word;
    } else {
      for (const char of word) {
        if (!fits(line + char)) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
  }
  return [...lines, line];
}

function drawDraft(svg, draft, label, y) {
  const group = add(svg, "g", {transform: "translate(48 " + y + ")"});
  text(group, 0, 0, label + "  /  " + modes[draft.mode], 17, "#096959", 700);
  text(group, 1000, 0, count(draft), 17, muted).setAttribute("text-anchor", "end");

  const title = text(group, 0, 0, "", 28, ink, 700);
  let offset = 6;
  for (const line of titleLines(draft.title)) {
    offset += 38;
    add(title, "tspan", {x: 0, y: offset}, line);
  }
  offset += 24;
  const strip = add(group, "g", {class: "strip", transform: "translate(0 " + offset + ")"});
  const legend = add(group, "g", {class: "legend", transform: "translate(0 " + (offset + 64) + ")"});
  let previousWidth = 0;
  for (const [i, section] of draft.sections.entries()) {
    const {start, end} = section.shape;
    const width = end - start;
    const fill = safeColor(section.color);
    const name = number(section.index) + "  " + section.name;
    const opacity = section.basis === "context" ? 0.55 : 1;
    const rect = add(strip, "rect", {
      class: "segment", "data-index": section.index, x: start, y: 0,
      width, height: 38, fill, "fill-opacity": opacity,
    });
    add(rect, "title", {}, [name, metric(draft, section), attribution(section)].filter(Boolean).join("  "));
    if (section.basis === "manual") {
      add(strip, "line", {class: "manual", x1: start, x2: end, y1: 43, y2: 43, stroke: ink, "stroke-width": 3});
    }
    if (i && !continues(draft.sections[i - 1], section)) {
      add(strip, "line", {
        x1: start, x2: start, y1: 0, y2: 38, stroke: "white",
        "stroke-width": Math.min(2, width / 4, previousWidth / 4),
      });
    }
    previousWidth = width;
    const x = (i % 4) * 250, top = Math.floor(i / 4) * 66;
    add(legend, "rect", {x, y: top, width: 5, height: 44, rx: 2, fill, "fill-opacity": opacity});
    const origin = sources[section.basis];
    text(legend, x + 17, top + 16, origin && origin !== section.name ? name + " · " + origin : name, 17, ink, 700);
    text(legend, x + 17, top + 41, metric(draft, section), 16, muted);
  }
  return y + offset + 64 + Math.ceil(draft.sections.length / 4) * 66;
}

export function buildSVG(current, baseline = null) {
  const svg = document.implementation.createDocument(svgNS, "svg", null).documentElement;
  svg.setAttribute("font-family", font);
  svg.setAttribute("role", "img");
  add(svg, "title", {}, baseline ? baseline.title + " → " + current.title : current.title);
  add(svg, "rect", {width: "100%", height: "100%", fill: "#FFFFFF"});
  let y = 48;
  if (baseline) {
    y = drawDraft(svg, baseline, "初稿", y) + 12;
    add(svg, "line", {x1: 48, x2: 1048, y1: y, y2: y, stroke: "#D7E2DF"});
    y += 48;
  }
  let height = drawDraft(svg, current, "当前稿", y) + 18;
  if (baseline && unit(current) !== unit(baseline)) {
    text(svg, 48, height, mixedNotice, 16, muted);
    height += 32;
  }
  svg.setAttribute("width", 1096);
  svg.setAttribute("height", height);
  svg.setAttribute("viewBox", "0 0 1096 " + height);
  return new XMLSerializer().serializeToString(svg);
}
