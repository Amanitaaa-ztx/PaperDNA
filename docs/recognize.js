import {parseText} from "./parser.js";
import {parseUnits, sentenceUnits} from "./units.js";
import {hasHan, measureDraft} from "./chinese.js";
import {zhRules} from "./zh-rules.js";
import {phraseRules} from "./phrase-rules.js";
import {constructionRules, weighCue} from "./constructions.js";
import {clauseUnits} from "./clauses.js";
import {inferContext} from "./context.js";
import {adjustBoundaries} from "./boundaries.js";

// Each rule contributes at most once per unit. Keep the matched text and its
// offsets in the reader only. The numbers rank cues, not estimated probabilities.
const citation = /\[\d+(?:\s*[,\u2013-]\s*\d+)*\]|\b[A-Z][\w'-]+ et al\.(?:\s*\(\d{4}[a-z]?\))?|\b[A-Z][\w'-]+(?: (?:and|&) [A-Z][\w'-]+)?(?:, | \()(?:19|20)\d{2}[a-z]?\)?/;
const background = [
  [3, /\b(?:has|have) (?:attracted|received|gained) (?:considerable|growing|increasing|significant) attention\b|\b(?:is|are) (?:one of|among) the most\b/i, "交代研究背景或关注程度"],
  [5, /\b(?:little is known|(?:remains?|is|are) (?:largely |still )?(?:unknown|unclear|poorly understood)|has not been (?:well |fully )?(?:studied|explored|established)|few studies have|lack of evidence|knowledge gap)\b/i, "指出研究空白"],
  [4, /\b(?:previous|prior|earlier|recent|existing|past) (?:studies|research|work|reports|literature|evidence|trials)\b/i, "回顾已有研究"],
  [3, /\b(?:is|are|has become|have become) (?:a |an )?(?:major|common|important|leading|critical|growing|widespread|key) (?:cause|problem|challenge|issue|factor|concern|risk|component|part|tool|barrier|role)\b|\b(?:is|are|has been|have been) widely (?:used|accepted|recognized)\b/i, "交代背景或问题的重要性"],
  [2, citation, "引用文献"],
];
const objective = [
  [3, /\b(?:to (?:assess|determine|test|explore|evaluate|examine|see|investigate|understand|find out)|we (?:asked|examined|tested|assessed|investigated)) whether\b/i, "提出待验证的问题"],
  [5, /\b(?:we (?:aim(?:ed)?|sought|intend(?:ed)?|set out)|(?:this|the|our) (?:study|paper|work|research) (?:aims?|aimed|seeks?|sought|was designed)) to\b|\b(?:the |our )?(?:primary |main )?(?:aim|purpose|objective|goal) (?:of (?:this|our|the) (?:study|paper|work|research|analysis) )?(?:was|is)\b/i, "直接说明研究目的"],
  [4, /^(?:to (?:assess|investigate|examine|determine|explore|evaluate|compare|test|identify|understand|quantify|estimate)|(?:in this (?:study|paper),? )?(?:we (?:investigated|examined|explored|assessed|evaluated|studied|investigate|examine|explore|assess|evaluate|propose|present|introduce|test whether|hypothesized)|(?:this|our) (?:study|paper|work|research) (?:investigates|examines|explores|evaluates|assesses|presents|proposes|addresses|investigated|examined|assessed|explored|evaluated)))\b/i, "提出研究问题或任务"],
];
const methods = [
  [5, /\bwe (?:(?:first|then|next|also|randomly|independently|systematically|retrospectively) )?(?:recruited|enrolled|randomi[sz]ed|assigned|allocated|interviewed|surveyed|collected|sampled|extracted|measured|analy[sz]ed|conducted|performed|trained|administered|recorded|compared|manipulated|coded|simulated|validated|selected|screened|computed|modelled|modeled)\b/i, "用过去时描述研究操作"],
  [5, /\b(?:was|were) (?:randomly |independently |prospectively |retrospectively |structurally |systematically |separately |jointly |subsequently |initially )?(?:assigned|allocated|randomi[sz]ed|recruited|enrolled|interviewed|measured(?! (?:as|at(?! \d+(?:\.\d+)? (?:weeks?|months?|years?|days?)\b)|to be) (?:approximately |about )?[+−-]?\d)|assessed|analy[sz]ed|collected|recorded|conducted|performed|administered|trained|evaluated|compared|extracted|selected|coded|simulated|validated|screened|divided into)\b/i, "用被动语态描述研究步骤"],
  [4, /\b(?:we (?:used|applied|included|divided|implemented|designed|developed)|(?:data|samples) (?:came|were obtained) from|(?:participants|students|subjects|patients) (?:received|completed|underwent)|(?:sample|cohort|study) (?:consisted of|included|comprised))\b/i, "说明样本、工具或干预方式"],
  [3, /\b(?:randomi[sz]ed (?:controlled )?trial|cross-sectional (?:study|survey)|retrospective (?:cohort|study)|prospective cohort|case-control study|(?:using|used) (?:a |an )?(?:(?:linear|logistic|multiple) regression|mixed[- ]effects model|t-test)|(?:p[- ]value|p) (?:of |[<≤] ?)?(?:less than )?0?\.\d+ (?:was|is) considered)\b/i, "说明研究设计或统计方法"],
  [1, /\b\d+ (?:participants|subjects|patients|volunteers|students|samples|respondents)\b/i, "给出样本规模"],
];
const observations = [
  [4, /\b(?:achiev(?:es?|ed)|attain(?:s|ed)?) (?:a |an )?(?:new )?(?:state[- ]of[- ]the[- ]art|\d+(?:\.\d+)?%)|\b(?:an? )?(?:increase|decrease|reduction|gain|improvement) of \d+(?:\.\d+)?%/i, "报告性能或量化差异"],
  [5, /\b(?:we (?:show that|find that|found|observed|detected|identified|demonstrated|showed)|(?:the |our )?(?:results|findings|data|analysis|analyses|experiments) (?:also |consistently |further )?(?:show(?:ed|s)?|reveal(?:ed|s)?|demonstrat(?:e|ed|es)|indicated))\b/i, "报告观察发现"],
  [5, /\b(?:increased|decreased|improved|rose|fell|reduced|declined|dropped|changed|grew|ranged|varied|went) (?:significantly )?(?:by|from|to|between) [+-]?\d+(?:\.\d+)?%?|\b\d+(?:\.\d+)?% (?:higher|lower|more|less|increase|decrease|reduction|improvement)\b/i, "报告定量变化或比例"],
  [4, /\b(?:no (?:statistically )?(?:significant )?differences? (?:was|were|in|between)|(?:was|were) (?:not )?(?:(?:statistically )?significantly )?(?:higher|lower|greater|smaller|associated with|correlated with|different|more likely|less likely)|significantly (?:higher|lower|increased|decreased|improved|reduced|outperformed)|outperform(?:ed|s)?|twice as (?:many|much|likely))\b/i, "比较差异或报告关联"],
  [4, /\b(?:p\s*[<=>≤≥]\s*0?\.\d+(?!\d)(?!\s+(?:was|is|as)\b)|95\s*%\s*(?:CI|confidence interval))\b/i, "给出统计检验或区间"],
  [3, /\b(?:accuracy|scores?|rates?|proportion|mean|median|prevalence|incidence|recall|sensitivity|specificity) (?:was|were|reached|averaged|of) \d+(?:\.\d+)?%?|\b(?:increased|decreased|improved|declined|rose|fell|dropped|doubled) (?:significantly|markedly|after|among|in|with)\b/i, "报告测量值或变化"],
];
const conclusion = [
  [5, /^(?:in conclusion|in summary|to conclude|to sum up|taken together|collectively|overall(?=,))\b|\bwe conclude\b/i, "明确归纳结论"],
  [3, /\b(?:may|could|can) (?:help|guide|enable|support|inform|improve|facilitate|reduce|provide|promote|benefit|serve|offer(?! (?:new |valuable |important |novel )?insights? into\b)|enhance|encourage|be applied to)\b/i, "指出潜在作用或应用"],
  [4, /\b(?:further|future) (?:research|studies|work|trials) (?:is|are|should|could|will)|\b(?:is|are) (?:needed|required|warranted) to\b/i, "提出后续研究方向"],
];
const interpretation = [
  [5, /\b(?:(?:these|our|the|those) (?:findings|results|observations|data|patterns)|(?<!findings of |results of |findings from |results from )this (?:finding|result|study|pattern)|this) (?:may |might |could )?(?:suggests?|indicates?|implies|imply|means?|highlights?|underscores?|supports?)\b/i, "从发现推导含义"],
];
const discussion = [
  [5, /\b(?:may|might|could|can) (?:be (?:explained by|due to|attributed to)|reflect|explain|account for)|\b(?:consistent with|in line with|in agreement with|in contrast to) (?:prior|previous|earlier|other|the)|\b(?:a |one |the )?(?:main |key |potential )?limitation of (?:this|our|the)\b/i, "解释发现、对照文献或讨论局限"],
  [4, /\b(?:one|a|another) (?:possible |likely |plausible )?explanation|\b(?:our|this) study (?:has|had) (?:several |some )?limitations\b/i, "讨论原因或局限"],
];
const paragraph = {
  TOPIC: [
    [4, /^(?:(?:one|a|another|the first) (?:important |key |major |central |fundamental )?(?:aspect|challenge|question|issue|factor|reason|advantage|limitation) (?:of|in|for|is|concerns)|there are (?:several|two|three|four) (?:main |key )?(?:reasons|ways|factors|challenges|aspects))\b/i, "引出要讨论的问题或要点"],
    [5, /^(?:this (?:paragraph|section|part)|the following (?:section|paragraph)) (?:focuses on|examines|discusses|addresses|describes|explores|considers|outlines|presents|deals with)\b/i, "引出本段主题"],
    [3, /\b(?:plays? (?:a|an) (?:key|important|central|crucial|major|critical|vital) role|is (?:a|an) (?:key|important|central|major|critical|essential) (?:factor|component|aspect|issue|part))\b/i, "概括主题的重要性"],
  ],
  CLAIM: [
    [3, /^[a-z][\w'-]*(?: [a-z][\w'-]*){0,5} (?:improves|enhances|increases|reduces|promotes|facilitates|predicts|contributes to|leads to|plays a role in)\b/i, "用一般现在时提出关系或影响"],
    [5, /\b(?:we|i) (?:argue|contend|claim|propose|maintain|believe|posit|assert|hypothesize|suggest) (?:that|a|an)|\b(?:our|my) (?:argument|claim|hypothesis) is\b/i, "明确提出论点"],
    [3, /\b(?:should (?:be|adopt|include|consider|provide|prioriti[sz]e)|must (?:be|include|consider|address)|(?:is|are) (?:essential|necessary|crucial|vital) (?:for|to)|(?:can|may|could) (?:improve|reduce|enhance|promote|encourage|increase|help))\b/i, "提出主张或可能的影响"],
  ],
  EVIDENCE: [
    ...observations,
    [4, /\b(?:for (?:example|instance)|as an example|according to|as (?:shown|reported|illustrated) in|(?:studies|research) (?:show|shows|have shown|has shown))\b/i, "举例或引述研究"],
    [4, citation, "引用文献"],
  ],
  EXPLANATION: [
    ...interpretation, ...discussion,
    [4, /\b(?:because|due to|the reason (?:is|for)|in other words|that is to say|which (?:suggests|means|indicates|implies|explains)|thereby|this explains)\b/i, "解释原因或含义"],
  ],
  TRANSITION: [
    [5, /^(?:(?:we (?:now |next )?|let us )turn to|turning to|moving (?:on )?to|the next (?:section|paragraph)|having (?:examined|discussed|considered))\b/i, "转向下一个话题"],
    [3, /^(?:however|in contrast|by contrast|nevertheless|on the other hand|moreover|furthermore|in addition|similarly|conversely|meanwhile|nonetheless|next)[, ]/i, "提示转折或衔接"],
  ],
  SUMMARY: [
    conclusion[0],
    [4, /^(?:thus|therefore|in short|to summari[sz]e|in sum|all in all)\b|\b(?:can|may|could|would) therefore\b/i, "归纳前文或推论"],
  ],
};

const rules = {
  abstract: {
    BACKGROUND: background, OBJECTIVE: objective, METHODS: methods, RESULTS: observations,
    CONCLUSIONS: [...conclusion, ...interpretation],
  },
  paper: {
    INTRODUCTION: [...background, ...objective], METHODS: methods, RESULTS: observations,
    DISCUSSION: [...discussion, ...interpretation], CONCLUSIONS: conclusion,
  },
  paragraph,
};

function positionCue(category, index, count) {
  if (count < 2) return "";
  if (index === 1 && ["BACKGROUND", "INTRODUCTION", "TOPIC"].includes(category)) return "位于开头";
  if (index === count && ["CONCLUSIONS", "SUMMARY"].includes(category)) return "位于末尾";
  return "";
}

// Join soft-wrapped Han characters, but preserve word boundaries in English.
// Start and end offsets on either side of a deleted gap differ.
function matchingText(text) {
  const gaps = [];
  const prose = text.replace(/\s+/gu, (run, start) => {
    if (hasHan(text[start - 1]) && hasHan(text[start + run.length])) {
      gaps.push({start, extra: run.length, removed: true});
      return "";
    }
    if (run.length > 1) gaps.push({start, extra: run.length - 1});
    return " ";
  });
  function offset(index, end = false) {
    for (const {start, extra, removed} of gaps) {
      if (index < start || (index === start && (end || !removed))) break;
      index += extra;
    }
    return index;
  }
  return {prose, offset};
}

function recognize({text, index}, mode, count) {
  const {prose, offset} = matchingText(text);
  const chinese = hasHan(text);
  const candidates = [];
  for (const [category, patterns] of Object.entries(rules[mode])) {
    const signals = [];
    let score = 0;
    const active = [...(chinese ? zhRules[mode][category] : []), ...patterns,
      ...(phraseRules[mode]?.[category] ?? []), ...(constructionRules[mode]?.[category] ?? [])];
    for (const [points, pattern, reason] of active) {
      if (pattern === citation && !/[a-z]{2}/i.test(prose)) continue;
      const match = pattern.exec(prose);
      if (!match) continue;
      if (chinese && pattern === citation && match[0].startsWith("[")) continue;
      if (chinese && /^p\s*[<≤]/i.test(match[0]) &&
          /^\s*(?:为|作为|视为|判定为|表示)/.test(prose.slice(match.index + match[0].length))) continue;
      const at = offset(match.index);
      const end = offset(match.index + match[0].trimEnd().length, true);
      const weight = mode === "abstract" ? weighCue(prose, category, match[0], points) : points;
      signals.push({reason: weight < points ? reason + "（与后文搭配，降低权重）" : reason,
        quote: text.slice(at, end), at, points: weight});
    }
    if (!signals.length) continue;
    // The same words can match a keyword and its longer construction.
    // Count the strongest cue once, but retain independent evidence.
    signals.sort((a, b) => b.points - a.points || b.quote.length - a.quote.length);
    const distinct = [];
    for (const hit of signals) {
      const contains = (a, b) => a.at <= b.at && a.at + a.quote.length >= b.at + b.quote.length;
      if (distinct.some(other => contains(other, hit) || contains(hit, other))) continue;
      distinct.push(hit);
      score += hit.points;
    }
    const position = positionCue(category, index, count);
    if (position) score++;
    candidates.push({category, signals: distinct, score, position});
  }

  candidates.sort((a, b) => b.score - a.score);
  const [first, second] = candidates;
  const margin = (first?.score ?? 0) - (second?.score ?? 0);
  const conflict = second && second.score >= 3 && margin < 2;
  if (!first || first.score < 3 || conflict) {
    return {category: "UNASSIGNED", basis: "unassigned", confidence: null,
      reason: conflict ? "conflict" : "weak", candidates: candidates.slice(0, 2)};
  }
  const confidence = first.score === 3 || second?.score >= 3 ? "低"
    : first.score >= 5 && margin >= 3 ? "高" : "中";
  return {category: first.category, basis: "heuristic", confidence, candidates: candidates.slice(0, 2)};
}

function subunits(text, sentences, mode) {
  let paragraph = 0, previous = null;
  const result = [];
  const classify = fragment => recognize({text: fragment, index: 1}, mode, 1);
  for (const [i, s] of sentences.entries()) {
    if (!previous || previous.label || s.label ||
        /[\r\n\u2028\u2029]/u.test(text.slice(previous.end, s.start))) paragraph++;
    const parts = s.label ? [s] : clauseUnits(text, s, classify, mode);
    for (const part of parts) result.push({...s, ...part, sentence: i + 1, paragraph});
    previous = s;
  }
  return result;
}

/** The app reuses direct predictions when an author changes a label. */
export function annotateSections(direct, overrides = new Map()) {
  const automatic = inferContext(direct);
  if (!overrides.size) return automatic;
  const edited = direct.map((s, i) => {
    const entry = overrides.get(s.index);
    if (!entry || entry.label !== s.label || entry.text !== s.text) return s;
    return {...automatic[i], original: automatic[i].category, originalBasis: automatic[i].basis,
      category: entry.category, basis: "manual"};
  });
  return inferContext(edited);
}

/** Keep CLI-compatible parsing separate from the web reader's inference. */
export function analyze(text, {mode, split = "auto", title, source, boundaries, context = true}, categories) {
  const byLabel = mode === "abstract" && (split === "auto" || split === "labels");
  const paper = byLabel && !hasHan(text)
    ? parseText(text, {title, source, ranges: true, warnUnassigned: split === "labels"}, categories)
    : parseUnits(text, {mode, split, source, title}, categories);
  if (byLabel && split === "auto") {
    // Only the unheaded prefix (possibly the entire abstract) needs sentence
    // boundaries. Explicit sections include continuation lines, as in the CLI.
    paper.sections = paper.sections.flatMap(section => section.label ? section :
      Array.from(sentenceUnits(text, section), part => ({...section, ...part})));
  }

  if (split === "auto" && (mode === "abstract" || mode === "paragraph")) {
    paper.sections = adjustBoundaries(text, subunits(text, paper.sections, mode), boundaries);
  }
  measureDraft(paper);
  for (const [i, section] of paper.sections.entries()) {
    section.index = i + 1;
    if (split !== "labels" && section.label === null) {
      Object.assign(section, recognize(section, mode, paper.sections.length));
    }
  }
  if (context) paper.sections = inferContext(paper.sections);
  return paper;
}
