// Standalone export tests. Use the same Node + Playwright setup as reader.cjs.
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {chromium} = require("playwright");

const categories = {
  OBJECTIVE: {name: "目的", color: "#8455B5"},
  METHODS: {name: "方法", color: "#D99728"},
  RESULTS: {name: "结果", color: "#19866F"},
  CONCLUSIONS: {name: "结论", color: "#CB565A"},
};

function draft(title, entries) {
  const word_count = entries.reduce((n, [, words]) => n + words, 0);
  const groups = new Map();
  let used = 0;
  const sections = entries.map(([category, words], i) => {
    const index = i + 1;
    const start = 1000 * used / word_count;
    used += words;
    const shape = {start, end: 1000 * used / word_count, share: words / word_count};
    const group = groups.get(category) ?? {category, words: 0, indices: []};
    group.words += words;
    group.indices.push(index);
    groups.set(category, group);
    return {
      ...categories[category], category, index, words, shape,
      percentage: Number((100 * shape.share).toFixed(1)) + "%",
      text: "PRIVATE BODY", label: "PRIVATE LABEL",
    };
  });
  const totals = Array.from(groups.values(), g => ({...g, share: g.words / word_count}));
  return {mode: "abstract", title, word_count, categories, sections, totals, targets: {}, suggestions: []};
}

async function checkExports(page) {
  const source = readFileSync(join(__dirname, "../docs/export.js"), "utf8");
  const review = readFileSync(join(__dirname, "../docs/review.js"), "utf8");
  const before = draft("A & B < C", [["OBJECTIVE", 6], ["METHODS", 6], ["RESULTS", 4], ["CONCLUSIONS", 4]]);
  const after = draft("Test ≥ 5", [["METHODS", 4], ["RESULTS", 6]]);
  after.targets = {
    METHODS: {min: 15, max: 45}, RESULTS: {min: 50, max: null},
    CONCLUSIONS: {min: null, max: 20}, OBJECTIVE: {min: null, max: null},
  };
  after.suggestions.push({title: "检查顺序", message: "对读两段。", indices: [1, 2], kind: "tip"});
  const long = draft('检查 <script>x</script> & "🧬" ' + "LongTitle".repeat(40),
    [["RESULTS", 4000], ["METHODS", 1], ["METHODS", 1], ["RESULTS", 3], ["CONCLUSIONS", 7]]);
  long.sections[0].color = "url(https://invalid.example/fill)";
  long.mode = "paper";
  const chinese = {...after, title: "中文稿件与排版".repeat(12), countUnit: "字"};
  chinese.sections = chinese.sections.map(section => ({
    ...section, basis: "heuristic", confidence: "高", text: "正文不公开", label: "原始标签不公开",
    matches: ["匹配片段不公开"],
  }));
  const context = draft("分句核对", [["METHODS", 2], ["METHODS", 1], ["METHODS", 3], ["RESULTS", 4]]);
  context.sections = context.sections.map((section, i) => ({
    ...section, paragraph: 1, sentence: i < 2 ? 1 : 2, label: i === 3 ? "PRIVATE LABEL" : null,
    basis: ["heuristic", "context", "manual", "Label"][i],
    confidence: ["高", "中", "低", null][i],
    context: {indices: [1, 3], reason: "PRIVATE REASON"}, matches: ["PRIVATE MATCH"],
  }));
  const files = await page.evaluate(async ({source, review, before, after, long, chinese, context}) => {
    // Serve both modules from memory, including the shared continuity rule.
    const moduleURL = code => URL.createObjectURL(new Blob([code], {type: "text/javascript"}));
    const dependency = moduleURL(review);
    const url = moduleURL(source.replace("./review.js", dependency));
    const {buildSVG, buildReport} = await import(url);
    URL.revokeObjectURL(url);
    URL.revokeObjectURL(dependency);
    return {
      single: buildSVG(before), pair: buildSVG(after, before), long: buildSVG(long),
      unusual: buildSVG({...long, title: "Control\x01char"}),
      report: buildReport(after, before), plain: buildReport(before),
      paragraph: buildReport({...long, mode: "paragraph"}),
      zh: buildReport(chinese, {...before, countUnit: "字"}),
      englishToChinese: buildReport(chinese, before),
      chineseToEnglish: buildReport({...before, countUnit: "词"}, chinese),
      zhImage: buildSVG(chinese), mixedImage: buildSVG(chinese, before),
      annotated: buildReport(context), contextImage: buildSVG(context),
      beforeContext: buildSVG(after, context),
    };
  }, {source, review, before, after, long, chinese, context});

  for (const result of Object.values(files)) {
    assert.doesNotMatch(result, /PRIVATE|不公开|undefined|NaN|invalid\.example|评分/);
  }
  assert.match(files.report, /方法 +6 词 \/ 30% → 4 词 \/ 40%（\+10 个百分点）/);
  assert.match(files.report, /结论 +4 词 \/ 20% → 未标出/);
  assert.match(files.report, /方法 +15%–45%/);
  assert.match(files.report, /结果 +至少 50%/);
  assert.match(files.report, /结论 +不超过 20%/);
  assert.match(files.report, /检查顺序（第 01、02 段）\n +对读两段。/);
  assert.match(files.plain, /未设置/);
  assert.doesNotMatch(files.plain, /初稿/);
  assert.match(files.paragraph, /方法 +2 词 .*第 02、03 句/);
  console.log("PASS text reports, target bounds, rule prompts and percentage-point changes");

  assert.match(files.zh, /20 字 · 4 段 → 10 字 · 2 段（-10 字）/);
  assert.match(files.zh, /方法 +6 字 \/ 30% → 4 字 \/ 40%（\+10 个百分点）/);
  assert.match(files.zh, /01 +方法 +4 字 · 40% +自动识别 · 置信度高/);
  assert.doesNotMatch(files.zh, /词|仅比较占比/);
  assert.match(files.englishToChinese, /方法 +30% → 40%（\+10 个百分点）/);
  assert.match(files.chineseToEnglish, /方法 +40% → 30%（-10 个百分点）/);
  for (const report of [files.englishToChinese, files.chineseToEnglish]) {
    assert.match(report, /计量单位不同，仅比较占比/);
    assert.match(report, /方法 +4 字 +40%/);
    assert.match(report, /方法 +6 词 +30%/);
    assert.doesNotMatch(report, /[+-]\d+ [词字]|[词字] \/|[词字] · \d+ 段 →/);
  }
  assert.match(files.mixedImage, /计量单位不同，仅比较占比/);
  assert.doesNotMatch(files.zhImage, /词|仅比较占比/);
  console.log("PASS Chinese count units, mixed-unit comparisons and privacy of matched phrases");

  assert.match(files.annotated, /01 +方法 +2 词 · 20% +自动识别 · 置信度高/);
  assert.match(files.annotated, /02 +方法 +1 词 · 10% +上下文推断 · 置信度中（参考第 01、03 项）/);
  assert.match(files.annotated, /03 +方法 +3 词 · 30% +手动标注\n/);
  assert.match(files.annotated, /04 +结果 +4 词 · 40% +原始标签/);
  assert.doesNotMatch(files.annotated, /置信度低/);
  const metadata = await page.evaluate(xml => {
    const doc = new DOMParser().parseFromString(xml, "image/svg+xml");
    const numeric = (selector, key) => [...doc.querySelectorAll(selector)].map(n => Number(n.getAttribute(key)));
    return {
      legend: doc.querySelector(".legend").textContent,
      positions: numeric(".segment", "data-index"),
      opacity: numeric(".segment", "fill-opacity"),
      dividers: numeric('.strip line[stroke="white"]', "x1"),
      manual: [numeric(".strip .manual", "x1"), numeric(".strip .manual", "x2")],
    };
  }, files.contextImage);
  assert.deepEqual(metadata.positions, [1, 2, 3, 4]);
  assert.deepEqual(metadata.opacity, [1, 0.55, 1, 1]);
  assert.deepEqual(metadata.dividers, [600]);
  assert.deepEqual(metadata.manual, [[300], [600]]);
  assert.match(metadata.legend, /自动识别.*上下文推断.*手动标注.*原始标签/);
  console.log("PASS context attribution, distinct manual marks, continuity and individual indices");

  const checkImage = async (xml, versions) => {
    const parsed = await page.evaluate(xml => {
      const doc = new DOMParser().parseFromString(xml, "image/svg+xml");
      return {
        valid: !doc.querySelector("parsererror") && doc.documentElement.localName === "svg",
        titles: [...doc.querySelectorAll("text:has(tspan)")].map(t => t.textContent),
        segments: [...doc.querySelectorAll(".strip")].map(strip =>
          [...strip.querySelectorAll(".segment")].map(n => [
            Number(n.getAttribute("x")), Number(n.getAttribute("width")),
          ])),
        labels: [...doc.querySelectorAll(".legend")].map(group => group.textContent),
        counts: [...doc.querySelectorAll('text[text-anchor="end"]')].map(node => node.textContent),
        tooltips: [...doc.querySelectorAll(".strip")].map(group => group.textContent),
        unsafe: !!doc.querySelector("script, foreignObject, image, [href], [onload], .selection"),
      };
    }, xml);
    assert.ok(parsed.valid);
    assert.ok(!parsed.unsafe);
    if (!versions) return;
    assert.deepEqual(parsed.titles, versions.map(draft => draft.title));
    assert.deepEqual(parsed.segments, versions.map(draft =>
      draft.sections.map(({shape}) => [shape.start, shape.end - shape.start])));
    for (const [i, draft] of versions.entries()) {
      const unit = draft.countUnit ?? "词";
      assert.ok(parsed.counts[i].startsWith(draft.word_count + " " + unit + " · "));
      for (const section of draft.sections) {
        const metric = section.words + " " + unit + " · " + section.percentage;
        assert.ok(parsed.labels[i].includes(String(section.index).padStart(2, "0") + "  " + section.name));
        assert.ok(parsed.labels[i].includes(metric));
        assert.ok(parsed.tooltips[i].includes(metric));
      }
    }
  };
  await checkImage(files.single, [before]);
  await checkImage(files.pair, [before, after]);
  await checkImage(files.zhImage, [chinese]);
  await checkImage(files.mixedImage, [before, chinese]);
  await checkImage(files.contextImage, [context]);
  await checkImage(files.beforeContext, [context, after]);
  await checkImage(files.long, [long]);
  await checkImage(files.unusual);
  console.log("PASS round-trip XML, special characters, repeated labels and exact segment boundaries");

  for (const svg of [files.single, files.pair, files.long, files.zhImage, files.mixedImage, files.beforeContext]) {
    await page.goto("data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
    assert.ok(await page.evaluate(() => {
      const {width, height} = document.documentElement.viewBox.baseVal;
      return [...document.querySelectorAll("text")].every(node => {
        const {left, right, top, bottom} = node.getBoundingClientRect();
        return left >= 0 && right <= width && top >= 0 && bottom <= height;
      });
    }), "exported SVG text should fit in the standalone image");
  }
  console.log("PASS standalone rendering and wrapped titles");
}

(async () => {
  const browser = await chromium.launch({executablePath: process.env.PAPERDNA_BROWSER});
  try {
    const page = await browser.newPage({viewport: {width: 1200, height: 1300}});
    const requests = [];
    page.on("request", request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
    await page.context().setOffline(true);
    await checkExports(page);
    assert.deepEqual(requests, []);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
