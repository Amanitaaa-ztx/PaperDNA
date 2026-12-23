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
  const files = await page.evaluate(async ({source, before, after, long}) => {
    const url = URL.createObjectURL(new Blob([source], {type: "text/javascript"}));
    const {buildSVG, buildReport} = await import(url);
    URL.revokeObjectURL(url);
    return {
      single: buildSVG(before), pair: buildSVG(after, before), long: buildSVG(long),
      unusual: buildSVG({...long, title: "Control\x01char"}),
      report: buildReport(after, before), plain: buildReport(before),
      paragraph: buildReport({...long, mode: "paragraph"}),
    };
  }, {source, before, after, long});

  for (const result of Object.values(files)) {
    assert.doesNotMatch(result, /PRIVATE|undefined|NaN|invalid\.example|评分/);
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
      for (const section of draft.sections) {
        assert.ok(parsed.labels[i].includes(String(section.index).padStart(2, "0") + "  " + section.name));
        assert.ok(parsed.labels[i].includes(section.words + " 词 · " + section.percentage));
      }
    }
  };
  await checkImage(files.single, [before]);
  await checkImage(files.pair, [before, after]);
  await checkImage(files.long, [long]);
  await checkImage(files.unusual);
  console.log("PASS round-trip XML, special characters, repeated labels and exact segment boundaries");

  for (const svg of [files.single, files.pair, files.long]) {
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
