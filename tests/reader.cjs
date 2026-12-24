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
  const split = get("#split");
  const language = get("#sample-language");
  const category = get("#category");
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
  const download = async (button, filename) => {
    await get("#export").click();
    const [file] = await Promise.all([page.waitForEvent("download"), get("#" + button).click()]);
    assert.equal(file.suggestedFilename(), filename);
    return require("node:fs").readFileSync(await file.path(), "utf8");
  };
  const fitsScreen = async width => {
    await page.setViewportSize({width, height: 850});
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
      [...document.querySelectorAll(".card,#paper-title,#body,#basis,.table-wrap")].every(el =>
        el.scrollWidth <= el.clientWidth + 1)), "horizontal overflow at " + width);
  };

  assert.equal(await input.inputValue(), "");
  assert.equal(await language.inputValue(), "zh");
  assert.equal(await text("#words"), "77");
  assert.equal(await text("#count-unit"), "字");
  assert.match(await text("#basis"), /尚不明确/);
  assert.equal(await text("#count"), "5");
  assert.match(await text("#basis"), /自动识别/);
  for (const width of [320, 360, 390, 880, 1440]) {
    await fitsScreen(width);
    assert.ok(await get(".table-wrap").evaluate(el => el.scrollHeight <= el.clientHeight + 1),
      "all five demo rows should fit at " + width);
  }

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
  assert.match(await text("#labels"), /材料与方法/);
  await page.keyboard.press("Escape");
  assert.ok(await get("#guide").isHidden());

  await language.selectOption("en");
  assert.equal(await input.inputValue(), "");
  assert.equal(await text("#words"), "37");
  assert.equal(await text("#count-unit"), "词");
  await get("#example").click();
  assert.equal(await text("#words"), "20");
  assert.equal(await text("#count"), "4");
  assert.deepEqual(await widths(), [300, 300, 200, 200]);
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

  await split.selectOption("labels");
  await input.fill("First line.\nSecond line.");
  await generate();
  await active(1, "First line.\nSecond line.");
  assert.equal(await get(".segment").getAttribute("fill"), "#89919C");
  assert.match(await text("#warnings"), /未分类/);
  assert.match(await text("#basis"), /unassigned/);
  await split.selectOption("auto");
  assert.equal(await text("#count"), "2");
  await active(1, "First line.");
  assert.equal(await category.inputValue(), "UNASSIGNED");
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
  for (const width of [1440, 1024, 880, 768, 390, 320]) await fitsScreen(width);
  await select(2);
  await active(2, "Short.");
  await get("#clear").click();
  await noResult();
  assert.equal(await input.inputValue(), "");
  assert.equal(await title.inputValue(), "");
  assert.equal(await text("#warnings"), "");
  await page.setViewportSize({width: 1280, height: 880});
  const mode = key => get('[data-mode="' + key + '"]').click();
  const mark = key => category.selectOption(key);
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
    const data = await download(button, "paperdna-comparison." + extension);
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
  assert.equal(await text("#words"), "40");
  assert.equal(await text("#count"), "5");
  assert.ok(await get("#saved").isHidden());
  assert.equal(await text("#target-title"), "设置篇幅目标");
  await get("#example").click();
  assert.equal(await text("#words"), "67");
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
  assert.equal(await text("#words"), "33");
  await get("#example").click();
  assert.equal(await text("#words"), "37");
  assert.equal(await text("#count"), "5");
  await input.fill("Dr. Smith agrees. It lasted 3.5 seconds. There was a note.");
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
  await input.fill("Dr. Smith agrees. It lasted 3.5 seconds. Our timing varied.");
  await generate();
  await select(2);
  assert.equal(await category.inputValue(), "EVIDENCE");
  await get("#revert").click();
  assert.equal(await category.inputValue(), "UNASSIGNED");
  await select(3);
  assert.equal(await category.inputValue(), "UNASSIGNED");
  await split.selectOption("lines");
  assert.equal(await text("#count"), "1");
  assert.equal(await category.inputValue(), "UNASSIGNED");
  await input.fill("CLAIM: A.\nEVIDENCE: B. C.\nEXPLANATION: D.");
  await generate();
  assert.equal(await text("#count"), "3");
  await split.selectOption("auto");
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
  await split.selectOption("sentences");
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

  // Check the inference path separately from the labelled examples above.
  const smartExample = async () => {
    await get("#smart-example").click();
    assert.equal(await split.inputValue(), "auto");
    assert.ok(await get("#demo-tag").isVisible());
    assert.ok(await input.inputValue());
    assert.match(await text("#rows"), /自动/);
  };
  const checkRoles = async (expected, originals) => {
    assert.equal(await text("#count"), String(expected.length));
    for (const [i, role] of expected.entries()) {
      await select(i + 1);
      assert.equal(await category.inputValue(), role);
      assert.match(await text("#rows .active"), /自动/);
      assert.match(await text("#rows .active"), /高|中|低/);
      assert.match(await text("#basis"), /自动识别/);
      if (originals) {
        await active(i + 1, originals[i]);
        await get("#locate").click();
        assert.equal(await selection(), originals[i]);
      }
    }
  };
  await page.setViewportSize({width: 1280, height: 880});
  const abstractRoles = ["BACKGROUND", "OBJECTIVE", "METHODS", "RESULTS", "CONCLUSIONS"];
  await smartExample();
  await checkRoles(abstractRoles);
  const prose = [
    "Little is known about feedback.",
    "We aimed to assess its effect.",
    "We recruited 120 students.",
    "Accuracy increased by 12%.",
    "These findings suggest that hints may help.",
  ];
  await title.fill("Feedback study");
  await input.fill(prose.join(" "));
  await generate();
  await checkRoles(abstractRoles, prose);
  await split.selectOption("labels");
  assert.equal(await category.inputValue(), "UNASSIGNED");
  assert.equal(await text("#count"), "1");
  await active(1, prose.join(" "));
  await split.selectOption("auto");
  await select(3);
  const originalBasis = await text("#basis");
  assert.match(originalBasis, /自动识别/);
  assert.match(originalBasis, /高|中|低/);
  assert.match(originalBasis, /We recruited/i);
  assert.deepEqual(await get("#body mark").allTextContents(), ["We recruited", "120 students"]);
  const originalShares = await text("#summary");
  const originalStats = await text("#section-stats");
  await mark("RESULTS");
  assert.match(await text("#basis"), /手动标注/);
  assert.match(await text("#basis"), /方法/);
  assert.notEqual(await text("#summary"), originalShares);
  await get("#revert").click();
  assert.equal(await category.inputValue(), "METHODS");
  assert.equal(await text("#basis"), originalBasis);
  assert.equal(await text("#section-stats"), originalStats);
  assert.equal(await text("#summary"), originalShares);
  await get("#locate").click();
  assert.equal(await selection(), prose[2]);
  assert.equal(await input.evaluate(el => el.selectionStart), prose.join(" ").indexOf(prose[2]));

  await get("#confirm").click();
  assert.equal(await category.inputValue(), "METHODS");
  assert.match(await text("#basis"), /手动标注/);
  await get("#revert").click();
  assert.equal(await text("#basis"), originalBasis);
  for (const width of [390, 320]) await fitsScreen(width);
  const report = await download("report", "paperdna.txt");
  assert.match(report, /(?:自动|置信)[^\n]{0,20}[高中低]/);
  assert.doesNotMatch(report, /Little is known|We aimed|We recruited|Accuracy increased|These findings/i);
  console.log("PASS English abstract demo, confidence, evidence, manual override, confirmation, undo and private TXT");

  await input.fill("It was a day. We aimed to assess its effect and we recruited 120 students.");
  await generate();
  assert.equal(await text("#count"), "2");
  for (const i of [1, 2]) {
    await select(i);
    assert.equal(await category.inputValue(), "UNASSIGNED");
  }
  assert.match(await text("#basis"), /冲突/);
  assert.match(await text("#basis"), /We aimed to/);
  assert.match(await text("#basis"), /we recruited/);
  await input.fill("Accuracy was 92%. We used a dataset.");
  await generate();
  assert.match(await text("#basis"), /置信度低/);
  assert.match(await text("#suggestions"), /低置信度/);
  await get("#confirm").click();
  assert.doesNotMatch(await text("#suggestions"), /低置信度/);
  await input.fill("Accuracy was 92%. We used a larger dataset.");
  await generate();
  assert.match(await text("#basis"), /手动标注/);
  await get("#revert").click();
  assert.match(await text("#suggestions"), /低置信度/);
  await mark("UNASSIGNED");
  assert.equal(await category.inputValue(), "UNASSIGNED");
  assert.doesNotMatch(await text("#suggestions"), /低置信度/);
  await input.fill("Accuracy was 93%. We used a larger dataset.");
  await generate();
  assert.equal(await category.inputValue(), "RESULTS");
  assert.match(await text("#basis"), /自动识别/);
  await input.fill("We aimed to test whether <i>scores</i> were higher.");
  await generate();
  await active(1, await input.inputValue());
  assert.equal(await get("#body i").count(), 0);
  await input.fill("LIMITATIONS: We recruited 120 students.\nRESULTS: We recruited 120 students.");
  await generate();
  assert.equal(await text("#section-label"), "LIMITATIONS");
  assert.equal(await category.inputValue(), "UNASSIGNED");
  await select(2);
  assert.equal(await category.inputValue(), "RESULTS");
  assert.match(await text("#basis"), /Label/);
  await get("#locate").click();
  assert.equal(await input.evaluate(el => el.selectionStart), (await input.inputValue()).lastIndexOf(prose[2]));
  await get("#clear").click();

  await mode("paper");
  await smartExample();
  const chapters = [
    "We recruited 120 students.",
    "Accuracy increased by 12%.",
    "This discrepancy may be explained by sampling bias.",
  ];
  await input.fill(chapters.join("\n\n"));
  await generate();
  await checkRoles(["METHODS", "RESULTS", "DISCUSSION"], chapters);
  await fitsScreen(320);
  await mode("paragraph");
  await smartExample();
  const argument = [
    "We argue that hints improve recall.",
    "For example, scores rose by 20%.",
    "This suggests that cues help retrieval.",
    "In summary, hints support recall.",
  ];
  await input.fill(argument.join(" "));
  await generate();
  await checkRoles(["CLAIM", "EVIDENCE", "EXPLANATION", "SUMMARY"], argument);
  await fitsScreen(390);
  await mode("paper");
  assert.equal(await input.inputValue(), chapters.join("\n\n"));
  await active(3, chapters[2]);
  assert.equal(await category.inputValue(), "DISCUSSION");
  await mode("abstract");
  await noResult();
  assert.equal(await input.inputValue(), "");
  console.log("PASS weak and conflicting signals, label priority, paper and paragraph roles, isolated sessions");

  await language.selectOption("zh");
  await smartExample();
  await checkRoles(abstractRoles);
  await select(3);
  assert.equal(await text("#section-stats"), "13 字 · 16.9%");
  assert.match(await text("#basis"), /随机分为/);
  assert.equal(await get("#body").getAttribute("lang"), "zh-CN");
  await mark("OBJECTIVE");
  assert.match(await text("#basis"), /手动标注/);
  await get("#revert").click();
  assert.equal(await category.inputValue(), "METHODS");
  await get("#locate").click();
  assert.equal(await selection(), "我们将120名学生随机分为两组。");
  await get("#example").click();
  assert.equal(await text("#words"), "77");
  assert.equal(await text("#section-label"), "背景");
  assert.match(await text("#basis"), /Label/);
  const inline = "【摘要】【目的】观察差异。【方法】纳入120名学生。【结果】正确率提高12.5%。【结论】反馈有用。";
  await input.fill(inline);
  await generate();
  assert.equal(await text("#count"), "4");
  await select(2);
  assert.equal(await text("#section-label"), "方法");
  await get("#locate").click();
  assert.equal(await selection(), "纳入120名学生。");
  await input.fill("方法：纳入120名学生。\nRESULTS: Scores rose by 12%.");
  await generate();
  assert.equal(await text("#words"), "10");
  assert.equal(await text("#measure"), "字数");
  assert.deepEqual(await widths(), [600, 400]);
  assert.match(await text("#summary"), /字数/);
  assert.match(await text("#section-stats"), /6 字 · 60%/);
  await get("#targets").click();
  await get("[name=METHODS-min]").fill("75");
  await get("#target-form [type=submit]").click();
  assert.match(await text("#suggestions"), /10 字.*6 字/);
  await get("#pin").click();
  await language.selectOption("en");
  assert.equal(await input.inputValue(), "方法：纳入120名学生。\nRESULTS: Scores rose by 12%.");
  assert.equal(await text("#words"), "10");
  await get("#example").click();
  assert.match(await text("#before"), /10 字/);
  assert.match(await text("#after"), /20 词/);
  assert.ok(await get("#unit-change").isVisible());
  for (const [button, ext] of [["report", "txt"], ["svg-export", "svg"]]) {
    const data = await download(button, "paperdna-comparison." + ext);
    assert.match(data, /10 字/);
    assert.match(data, /20 词/);
    assert.match(data, /仅比较占比/);
    assert.doesNotMatch(data, /名学生|Scores rose|We studied/);
  }
  await get("#clear").click();
  await language.selectOption("zh");
  await mode("paper");
  await smartExample();
  await checkRoles(["INTRODUCTION", "METHODS", "RESULTS", "DISCUSSION", "CONCLUSIONS"]);
  await get("#example").click();
  assert.equal(await text("#words"), "76");
  await select(4);
  assert.equal(await text("#section-label"), "讨论");
  await get("#locate").click();
  assert.equal(await selection(), "这一差异可能是由于两组的注意力分配不同。");
  await mode("paragraph");
  await smartExample();
  await checkRoles(["TOPIC", "CLAIM", "EVIDENCE", "EXPLANATION", "SUMMARY"]);
  assert.equal(await text("#words"), "68");
  await get("#example").click();
  await select(3);
  assert.equal(await text("#section-label"), "证据");
  await fitsScreen(320);
  console.log("PASS Chinese cues, inline labels, corrections, precise selection, bilingual counts, targets and both exports");
  await mode("abstract");
  await get("#clear").click();
  await get("#compound").click();
  const exampleText = await input.inputValue();
  const total = await text("#words");
  assert.equal(await text("#count"), "6");
  await select(5);
  assert.match(await text("#basis"), /上下文推断/);
  assert.match(await text("#basis"), /04/);
  assert.equal(await get("#strip .segment").nth(4).getAttribute("fill-opacity"), "0.55");
  await get("#scope [data-scope=sentence]").click();
  assert.equal(await text("#body"), exampleText.split("。")[1] + "。");
  await get("#scope [data-scope=paragraph]").click();
  assert.equal(await text("#body"), exampleText);
  await get("#body .nearby").first().press("Enter");
  assert.equal(await category.inputValue(), "OBJECTIVE");
  await get("#scope [data-scope=clause]").click();
  await select(5);
  await get("#confirm").click();
  assert.match(await text("#rows .active"), /手动/);
  await get("#revert").click();
  await get("#basis .references button").first().click();
  assert.equal(await category.inputValue(), "RESULTS");
  await category.selectOption("METHODS");
  await select(5);
  assert.equal(await category.inputValue(), "METHODS");
  await select(4);
  await get("#revert").click();
  await select(5);
  assert.equal(await category.inputValue(), "RESULTS");
  const clauseReport = await download("report", "paperdna.txt");
  assert.match(clauseReport, /上下文推断/);
  assert.doesNotMatch(clauseReport, /高中生群体|调查法/);
  await select(6);
  await get("#confirm").click();
  await select(1);
  await get("#boundary-edit").click();
  await get("#join").click();
  assert.equal(await text("#count"), "5");
  assert.equal(await text("#words"), total);
  const joined = await text("#body");
  assert.match(joined, /问卷调查法/);
  await get("#boundary-edit").click();
  assert.ok(await get("#cut").isDisabled());
  await get("#cut-text").press("Home");
  await get("#cut-text").press("ArrowRight");
  await get("#cut-text").evaluate((el, i) => el.setSelectionRange(i,i), joined.indexOf("，") + 1);
  await get("#cut").click();
  assert.equal(await text("#count"), "6");
  assert.equal(await text("#words"), total);
  await select(2);
  await get("#locate").click();
  assert.equal(await selection(), "本研究采用问卷调查法，");
  await select(6);
  assert.match(await text("#rows .active"), /手动/);
  await get("#boundary-reset").click();
  assert.equal(await input.inputValue(), exampleText);
  await fitsScreen(320);
  await fitsScreen(1440);
  await split.selectOption("sentences");
  assert.equal(await text("#count"), "3");
  assert.ok(await get("#reading-tools").isHidden());
  await split.selectOption("auto");
  await language.selectOption("en");
  await get("#compound").click();
  assert.equal(await text("#count"), "6");
  await select(1);
  await get("#boundary-edit").click();
  await get("#cut-text").press("Home");
  await get("#cut-text").press("ArrowRight");
  assert.ok(await get("#cut").isDisabled());
  await page.keyboard.press("Escape");
  await get("#clear").click();
  console.log("PASS clause views, context, human corrections, split/merge, exact counts and private export");
  const attached = "We investigate local changes using station reports.";
  await input.fill(attached);
  await generate();
  assert.equal(await text("#count"), "1");
  const hint = page.getByRole("button", {name: "查看建议分界"});
  await hint.click();
  assert.equal(await get("#cut-text").evaluate(el => el.selectionStart), attached.indexOf("using"));
  await page.keyboard.press("Escape");
  assert.equal(await text("#count"), "1");
  await hint.click();
  await get("#cut").click();
  assert.equal(await text("#count"), "2");
  await select(2);
  assert.equal(await text("#body"), "using station reports.");
  assert.equal(await category.inputValue(), "UNASSIGNED");
  assert.equal(await hint.count(), 0);
  await get("#boundary-reset").click();
  assert.equal(await hint.count(), 1);
  assert.equal(await input.inputValue(), attached);
  await fitsScreen(320);
  await get("#clear").click();
  console.log("PASS optional boundary preview, cancellation, correction and restore");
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
