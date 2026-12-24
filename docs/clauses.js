import {hasHan} from "./chinese.js";
import {protectedInterior, space, trimRange, unit} from "./units.js";

// A boundary is a hypothesis. Keep its punctuation with the left span, and
// keep the introductory phrase ("However,", "结果显示，") with its complement.
const chineseIntro = /(?:表明|显示|认为|发现|指出|提示|说明|可见|为例|为(?:研究|调查|分析|观察|实验|测量)?对象|相比|相比较|所示|例如|比如|因此|其中|也就是说|总之|综上(?:所述)?|总体而言|然而|此外|相反|首先|然后|随后|其次|最后|接下来|进一步|具体而言|与此同时)$|^(?:据|基于|根据|鉴于|针对)/u;
const englishIntro = /^(?:and )?(?:however|nevertheless|in contrast|by contrast|moreover|in addition|for example|for instance|thus|therefore|overall|in conclusion|in summary|taken together|in this study|first(?:ly)?|second(?:ly)?|finally|next|then|subsequently|e\.g\.|i\.e\.)$|^(?:based on|according to|as shown in)\b/i;
const marker = /[（(](?:\d{1,2}|[ivx]{1,4}|[一二三四五六七八九十])[)）]|[①-⑳]|(?:^|(?<=[\s,，:：;；]))\d{1,2}(?:[)）、]|\.(?=\s))/giu;

function boundaries(body) {
  const mask = protectedInterior(body), han = hasHan(body);
  const cuts = [];
  let last = 0;
  for (const {index, 0: sign} of body.matchAll(/[,，;；:：]/gu)) {
    if (mask[index]) continue;
    // For English, never turn a single whitespace token into two. In both
    // languages keep thousands separators, decimals, and numerical lists.
    if (!han && !space.test(body[index + 1] ?? "")) continue;
    if (/[，,:：]/u.test(sign) && /\d/.test(body[index - 1]) && /\d/.test(body[index + 1])) continue;
    const prefix = body.slice(last, index).trim();
    last = index + 1;
    if (chineseIntro.test(prefix) || englishIntro.test(prefix)) continue;
    cuts.push({at: last, strong: /[;；]/u.test(sign)});
  }
  // A single parenthesised number can be a reference. Require a sequence
  // before splitting an inline numbered list without punctuation.
  let seen = false;
  for (const {index} of body.matchAll(marker)) {
    if (mask[index]) continue;
    if (seen && (han || space.test(body[index - 1]))) cuts.push({at: index, numbered: true});
    seen = true;
  }
  return cuts.sort((a, b) => a.at - b.at);
}

// These tests describe grammatical boundaries. The caller still owns all
// semantic labels, scores, and confidence estimates.
const statistic = /^(?:[±+\-−]?\d+(?:[.．]\d+)?\s*(?:[%％]|±|[–~至])|(?:p\s*值?|[trzfnβ]|or|rr|hr|md|sd|se|i[2²])\s*[<>=≤≥＜＞＝:：\d]|(?:ci|confidence interval)\b|置信区间|标准差|均值差|比值比|相关系数|差异(?:无|有|具有)统计学意义)/iu;
const dependent = /^(?:(?:including|such as|respectively|with|without|using|as well as|who|whose|whom|where)\b|e\.g\.|i\.e\.|which (?!suggests|indicates|implies|means))|^(?:并(?!且|进一步)|分别为|依次为|包括|即为|例如有|如图所示的|均为|共计|其中\s*\d+\s*(?:名|例|位|份)(?:为|是))/iu;
const chineseStep = /^(?:首先|其次|然后|随后|最后|接着|接下来|再|并进一步|进一步)?[，,]?\s*(?:我们|本文|本研究|研究者|研究团队)?(?:采用|使用|运用|利用|选取|招募|纳入|采集|收集|提取|测量|记录|比较|分析|构建|计算|调查|检验|检测|随机分|将.{1,30}分[成为]|对.{2,45}(?:进行|开展|实施|予以|测量|测评|随访))/u;
const englishStep = /^(?:(?:first|then|next|finally|subsequently),?\s+)?(?:we (?:then )?)?(?:recruited|collected|recorded|enrolled|assigned|analy[sz]ed|measured|conducted|performed|calculated|compared|tested|interviewed|surveyed|assessed|used|evaluated)\b/i;
const transition = /^(?:其中|相比之下|与之相比|而|但是|然而|相反|另一方面|此外|进一步分析|因此|由此)|^(?:whereas|while|but|however|in contrast|by contrast|therefore|thus)\b/iu;
const finding = /^(?:(?:我们)?发现|这(?:一结果|些发现)?(?:说明|表明|提示|意味着)|(?:实验|研究|分析)?结果(?:显示|表明|提示))|^(?:we found|these (?:results|findings) (?:show|suggest|indicate)|this (?:suggests|implies|indicates)|(?:which )?(?:suggests|suggesting|indicating))\b/iu;
const predicate = /(?:发现|观察到|显著|相关|影响|增加|下降|提高|减少|降低|改善|更[高低强弱好差]|未见|无明显|差异|能够|有助于|旨在|探讨|考察|评估)|\b(?:is|are|was|were|has|have|had|did|can|may|could|show|found|rose|fell|\w{3,}ed)\b/iu;

function describe(fragment, classify) {
  const clean = fragment.trim().replace(/[,，;；]$/u, "").trimEnd();
  const bare = clean.replace(/^(?:and\s+|并且)(?=.)/iu, "");
  if (statistic.test(bare) || dependent.test(bare)) return null;
  // Tiny noun phrases, numbers, and list items are not independent assertions.
  const han = clean.match(/\p{Script=Han}/gu)?.length ?? 0;
  const words = clean.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
  if (han ? han < 5 : words < 3) return null;
  const {category, reason, candidates} = classify(fragment);
  const role = category === "UNASSIGNED" ? null : category;
  const independent = chineseStep.test(bare) || englishStep.test(bare) || finding.test(bare);
  // A weak cue can support a complete clause next to an action, but cannot
  // by itself establish a change in function or assign the clause a role.
  const supported = reason === "weak" && candidates?.[0]?.score > 0;
  if (!role && !independent && !supported && !predicate.test(bare)) return null;
  return {role, independent, transition: transition.test(bare)};
}

function separate(left, right, boundary) {
  if (!left || !right) return false;
  if (boundary.strong || boundary.numbered) return true;
  if (left.role && right.role && left.role !== right.role) return true;
  return right.transition || right.independent;
}

/** Subdivide a single natural sentence, retaining exact editor coordinates. */
export function clauseUnits(text, {start, end}, classify) {
  const body = text.slice(start, end);
  const cuts = boundaries(body);
  if (!cuts.length) return [unit(text, {start, end})];

  const parts = [];
  let left, boundary, cursor = start, group = start;
  for (const cut of [...cuts, {at: body.length}]) {
    const stop = start + cut.at;
    const range = trimRange(text, cursor, stop);
    if (range.start < range.end) {
      const right = describe(text.slice(range.start, range.end), classify);
      if (boundary && separate(left, right, boundary)) {
        parts.push(unit(text, trimRange(text, group, cursor)));
        group = cursor;
      }
      if (right) left = right;
    }
    cursor = stop;
    boundary = cut;
  }
  parts.push(unit(text, trimRange(text, group, end)));
  return parts;
}
