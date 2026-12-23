// Start the static site first. See AGENTS.md for the available overrides.
const assert = require("node:assert/strict");
const {chromium} = require("playwright");

async function checkReader(page) {
  const url = process.env.PAPERDNA_URL || "http://127.0.0.1:8000/";
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(url, {waitUntil: "networkidle"});
  const initialURL = page.url();
  const ids = await page.locator("[id]").evaluateAll(nodes => nodes.map(el => el.id));
  assert.equal(ids.length, new Set(ids).size, "every element id must be unique");
  const get = selector => page.locator(selector);
  const text = selector => get(selector).textContent();
  const input = get("#abstract");
  const title = get("#title");
  const generate = () => get("#generate").click();
  const select = index => get('#strip [data-index="' + index + '"]').click();
  const widths = () => get("#strip .segment").evaluateAll(nodes =>
    nodes.map(node => Number(node.getAttribute("width"))));
  const active = async (index, expected) => {
    assert.equal(await get("#rows input:checked").inputValue(), String(index));
    assert.equal(await get("#rows .active").getAttribute("data-index"), String(index));
    assert.equal(await text("#body"), expected);
    const segment = get('#strip [data-index="' + index + '"]');
    for (const attr of ["x", "width"]) {
      assert.equal(await get("#strip .selection").getAttribute(attr), await segment.getAttribute(attr));
    }
  };
  const noResult = async () => {
    assert.equal(await get("#result").isVisible(), false);
    assert.equal(await get("#strip .segment, #rows tr").count(), 0);
    assert.equal(await text("#body"), "");
    assert.equal(await text("#paper-title"), "");
  };

  assert.equal(await input.inputValue(), "");
  assert.equal(await text("#words"), "20");
  assert.equal(await text("#count"), "4");
  assert.deepEqual(await widths(), [300, 300, 200, 200]);

  // Block any request after page load. Parsing and navigation must still work.
  const requests = [];
  await page.route("**/*", route => {
    requests.push(route.request().resourceType());
    return route.abort();
  });
  await page.context().setOffline(true);
  await get("#guide-open").click();
  assert.ok(await get("#guide").isVisible());
  assert.match(await text("#labels"), /MATERIALS AND METHODS/);
  await page.keyboard.press("Escape");
  assert.ok(await get("#guide").isHidden());

  await get("#example").click();
  assert.match(await input.inputValue(), /^OBJECTIVE: We studied/);
  assert.ok(await get("#demo-tag").isVisible());
  const sentences = [
    "We studied feedback during image reading.",
    "Students received hints after each image.",
    "Students revisited more images.",
    "Feedback may guide review.",
  ];
  await active(1, sentences[0]);
  await page.keyboard.press("Tab");
  assert.ok(await get("#rows input:checked").evaluate(el => el.matches(":focus")));
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await active(3, sentences[2]);
  assert.equal(await text("#section-label"), "RESULTS");
  assert.equal(await text("#section-stats"), "4 词 · 20%");
  assert.match(await text("#basis"), /Label/);
  for (const i of [4, 2, 1, 3]) {
    await select(i);
    await active(i, sentences[i - 1]);
  }
  await get("#previous").click();
  await active(2, sentences[1]);
  await get("#following").click();
  await active(3, sentences[2]);
  console.log("PASS 20-word demo, keyboard, all segments, pager and guide");

  await title.fill("");
  await noResult();
  await input.fill("METHODS: First.\nRESULTS: Second.\nMETHODS: Third.");
  await generate();
  assert.equal(await text("#paper-title"), "摘要 A");
  assert.ok(await get("#demo-tag").isHidden());
  await active(1, "First.");
  await get("#rows tr").nth(2).locator("td").first().click();
  await active(3, "Third.");
  assert.equal(await text("#section-stats"), "1 词 · 33.3%");
  await input.fill("METHODS: We compared two groups.\nRESULTS: Both groups improved after two sessions.");
  await noResult();
  await generate();
  await active(1, "We compared two groups.");
  assert.deepEqual(await widths(), [400, 600]);
  assert.equal(await text("#words"), "10");

  await input.fill("First line.\nSecond line.");
  await generate();
  await active(1, "First line.\nSecond line.");
  assert.equal(await get(".segment").getAttribute("fill"), "#89919C");
  assert.match(await text("#warnings"), /未分类/);
  assert.match(await text("#basis"), /unassigned/);
  await input.fill("AIM:\nLIMITATIONS: Time.\nMETHODS: Test.");
  await generate();
  await active(1, "Time.");
  assert.equal(await text("#count"), "2");
  assert.match(await text("#warnings"), /跳过.*LIMITATIONS/);
  for (const empty of ["   \n", "METHODS:\nRESULTS: "]) {
    await input.fill(empty);
    await generate();
    await noResult();
    assert.ok(await get("#empty").isVisible());
    assert.ok(await get("#input-error").isVisible());
    assert.match(await text("#empty-title"), /没有可统计/);
  }
  console.log("PASS replacement, duplicates, unknown labels, unlabeled and empty input");

  const heading = "A & B < C " + "VeryLongTitle".repeat(12);
  const literal = '<img src="/no-request" onerror="window.problem=1"> & <script>test()</script>';
  await title.fill(heading);
  await input.fill("METHODS: " + "word ".repeat(2000) + "\nMETHODS: " + literal + "\nRESULTS: One.");
  assert.ok(await get("#input-error").isHidden());
  await generate();
  assert.equal(await text("#paper-title"), heading);
  assert.ok((await widths())[2] < 0.5);
  assert.equal(await get("#strip text, #detail img, #detail script").count(), 0);
  await get("#rows label").nth(1).click();
  await active(2, literal);
  assert.equal(await get("#detail img, #detail script").count(), 0);
  await page.keyboard.press("ArrowDown");
  await active(3, "One.");
  const many = Array.from({length: 25}, (_, i) => "RESULTS: Sentence " + i + ".");
  await input.fill(many.join("\n"));
  await generate();
  await select(25);
  await active(25, "Sentence 24.");
  assert.ok(await get(".table-wrap").evaluate(el => el.scrollTop > 0));
  await input.fill("METHODS: " + "X".repeat(320) + "\nRESULTS: Short.\nLIMITATIONS: Query.");
  await generate();
  for (const width of [1440, 1024, 880, 768, 390, 320]) {
    await page.setViewportSize({width, height: 850});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll(".card,#paper-title,#body,.table-wrap")].every(el =>
        el.scrollWidth <= el.clientWidth + 1)), "horizontal overflow at " + width);
  }
  await select(2);
  await active(2, "Short.");
  await get("#clear").click();
  await noResult();
  assert.equal(await input.inputValue(), "");
  assert.equal(await title.inputValue(), "");
  assert.equal(await text("#warnings"), "");
  await page.setViewportSize({width: 1280, height: 880});
  const mode = key => get('[data-mode="' + key + '"]').click();
  const mark = category => get("#category").selectOption(category);
  const selection = () => input.evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd));
  await get("#example").click();
  await get("#targets").click();
  await get("[name=METHODS-min]").fill("35");
  await get("[name=METHODS-max]").fill("25");
  await get("#target-form [type=submit]").click();
  assert.ok(await get("#target-error").isVisible());
  await get("[name=METHODS-max]").fill("");
  await get("[name=RESULTS-min]").fill("66");
  await get("#target-form [type=submit]").click();
  assert.match(await text("#target-error"), /100%/);
  await get("[name=RESULTS-min]").fill("");
  await get("#target-form [type=submit]").click();
  assert.match(await text("#suggestions"), /方法占比低于目标/);
  await get(".locations button[data-index='2']").first().click();
  assert.equal(await selection(), sentences[1]);
  await get("#pin").click();
  assert.ok(await get("#saved").isVisible());
  await input.fill("METHODS: We compared two groups.\nRESULTS: Both groups improved after two sessions.");
  assert.ok(await get("#audit").isHidden());
  assert.ok(await get("#export").isHidden());
  await title.fill("A & B < C");
  await generate();
  assert.doesNotMatch(await text("#suggestions"), /方法占比低于目标/);
  assert.equal(await get("#before-strip .segment").count(), 4);
  assert.equal(await get("#after-strip .segment").count(), 2);
  assert.match(await text("#summary"), /方法目标 35–100%30%40%\+10/);
  assert.ok(await get("#comparison").isVisible());

  for (const [button, extension] of [["report", "txt"], ["svg-export", "svg"]]) {
    await get("#export").click();
    const [file] = await Promise.all([page.waitForEvent("download"), get("#" + button).click()]);
    assert.equal(file.suggestedFilename(), "paperdna-comparison." + extension);
    const data = require("node:fs").readFileSync(await file.path(), "utf8");
    assert.doesNotMatch(data, /We compared|Students received|Both groups/);
    if (extension === "txt") {
      assert.match(data, /A & B < C/);
      assert.match(data, /10 个百分点/);
    } else {
      const svg = await page.evaluate(xml => {
        const doc = new DOMParser().parseFromString(xml, "image/svg+xml");
        return [doc.querySelectorAll("g.strip").length, doc.querySelector("title")?.textContent];
      }, data);
      assert.deepEqual(svg, [2, "Feedback in image reading → A & B < C"]);
    }
  }
  console.log("PASS target bounds, source ranges, before/after and actual TXT + SVG downloads");

  await mode("paper");
  assert.equal(await text("#words"), "67");
  assert.equal(await text("#count"), "5");
  assert.ok(await get("#saved").isHidden());
  assert.equal(await text("#target-title"), "设置篇幅目标");
  await get("#example").click();
  await select(3);
  await get("#locate").click();
  assert.equal(await selection(), await text("#body"));
  await input.fill("## 1. Introduction\nOpening.\n2.1 Methods\nSame.\n3. Results\nSame.\nDiscussion: " + "discussion ".repeat(300) + "\nConclusions: End.");
  await generate();
  await select(3);
  await get("#locate").click();
  assert.equal(await input.evaluate(el => el.selectionStart === el.value.lastIndexOf("Same.")), true);
  await select(5);
  await get("#locate").click();
  assert.equal(await selection(), "End.");
  await page.waitForFunction(() => document.querySelector("#abstract").scrollTop > 0, null, {timeout: 2000});

  await mode("paragraph");
  assert.equal(await text("#words"), "37");
  assert.equal(await text("#count"), "5");
  await input.fill("Dr. Smith agrees. We measured 3.5 seconds. We repeated the task.");
  await generate();
  assert.equal(await text("#count"), "3");
  assert.equal(await get("#suggestions article").count(), 1);
  await mark("CLAIM");
  await select(2);
  await mark("EVIDENCE");
  await select(3);
  await mark("EXPLANATION");
  assert.ok(await get("#warnings").isHidden());
  assert.match(await text("#suggestions"), /证据对应到论点/);
  assert.match(await text("#basis"), /手动标注/);
  await input.fill("Dr. Smith agrees. We measured 3.5 seconds. Our timing varied.");
  await generate();
  await select(2);
  assert.equal(await get("#category").inputValue(), "EVIDENCE");
  await get("#revert").click();
  assert.equal(await get("#category").inputValue(), "UNASSIGNED");
  await select(3);
  assert.equal(await get("#category").inputValue(), "UNASSIGNED");
  await get("#split").selectOption("lines");
  assert.equal(await text("#count"), "1");
  assert.equal(await get("#category").inputValue(), "UNASSIGNED");
  await input.fill("CLAIM: A.\nEVIDENCE: B. C.\nEXPLANATION: D.");
  await generate();
  assert.equal(await text("#count"), "3");
  await get("#split").selectOption("auto");
  assert.equal(await text("#count"), "4");
  assert.match(await text("#summary"), /证据250%/);

  await mode("abstract");
  assert.equal(await title.inputValue(), "A & B < C");
  assert.ok(await get("#comparison").isVisible());
  await get("#forget").click();
  assert.ok(await get("#comparison").isHidden());
  assert.equal(await text("#before"), "");
  await input.fill(sentences.join(" "));
  await generate();
  await get("#split").selectOption("sentences");
  assert.equal(await text("#count"), "4");
  await select(3);
  await mark("RESULTS");
  await get("#locate").click();
  assert.equal(await selection(), sentences[2]);
  await get("#pin").click();
  for (const width of [390, 320]) {
    await page.setViewportSize({width, height: 830});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await get("#targets").click();
    assert.ok(await get("#settings").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await page.keyboard.press("Escape");
  }
  await get("#clear").click();
  assert.ok(await get("#saved").isHidden());
  await noResult();
  assert.equal(await text("#suggestions"), "");
  console.log("PASS three independent modes, sentence/line boundaries, manual overrides, restore, clear and mobile layouts");
  assert.equal(page.url(), initialURL);
  assert.deepEqual(await page.evaluate(() => [localStorage.length, sessionStorage.length]), [0, 0]);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log("PASS literal markup, long titles, tiny segments, scrolling, 6 viewport widths, clear and offline privacy");
}

(async () => {
  const browser = await chromium.launch({executablePath: process.env.PAPERDNA_BROWSER});
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 900}});
    page.setDefaultTimeout(8000);
    await checkReader(page);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
