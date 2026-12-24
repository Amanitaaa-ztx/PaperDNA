import {categories, sample} from "./data.js";

const {METHODS, RESULTS, CONCLUSIONS, UNASSIGNED} = categories;
const other = {name: "其他", color: "#916444", aliases: []};

const chineseAliases = {
  BACKGROUND: ["研究背景", "引言", "前言"],
  OBJECTIVE: ["研究目的", "目标", "研究目标"],
  METHODS: ["研究方法", "材料与方法", "材料和方法", "资料与方法", "对象与方法", "研究对象与方法", "研究设计", "实验方法", "方法与材料"],
  RESULTS: ["研究结果", "实验结果", "实证结果", "主要结果", "研究发现"],
  CONCLUSIONS: ["研究结论", "结语", "结论与展望", "总结与展望", "小结"],
  ABSTRACT: ["中文摘要", "内容摘要"],
  INTRODUCTION: ["前言", "绪论", "背景", "研究背景", "文献综述"],
  DISCUSSION: ["分析与讨论", "讨论与分析", "结果分析"],
  OTHER: ["参考文献", "致谢", "附录", "补充材料", "关键词"],
  TOPIC: ["主题", "中心句"], CLAIM: ["观点", "主张", "论点句"],
  EVIDENCE: ["论据", "例证", "举例"], EXPLANATION: ["分析", "阐释", "论证"],
  TRANSITION: ["过渡句", "衔接"], SUMMARY: ["小结", "结论", "总结句"],
};

// Generate a labelled and an unlabelled version from the same fictional prose.
function chineseSamples(title, labels, sentences, paper = false) {
  const lines = sentences.map((text, i) => labels[i] + (paper ? "\n" : "：") + text);
  return {
    sample: {title, text: lines.join(paper ? "\n\n" : "\n")},
    unlabelled: {title, text: sentences.join(paper ? "\n\n" : "")},
  };
}

// Aliases map explicit headings. Language cues for unlabelled prose live in recognize.js.
export const modes = {
  abstract: {
    name: "摘要", unit: "段", auto: "自动分区", heading: "段落",
    categories, sample,
    unlabelled: {
      title: "Hints and image recall",
      text: "Little is known about the effect of hints on image review. We aimed to assess whether hints improve recall. We recruited 120 students. Accuracy increased by 12%. These findings suggest that hints may help students remember details.",
    },
    hint: "优先保留标签。无标签时按句内功能分区，参考同段上下文。",
    zh: chineseSamples("图像提示对记忆的影响", ["背景", "目的", "方法", "结果", "结论"], [
      "图像提示对记忆的影响尚不明确。", "本研究旨在评估提示对图像记忆的影响。",
      "我们将120名学生随机分为两组。", "结果显示，提示组的正确率提高了12%。",
      "研究结果表明，适当的提示有助于改善记忆。",
    ]),
    placeholder: "粘贴中文或英文摘要，可直接使用无标签的原文…\n\n本研究旨在评估……\n我们将120名学生随机分为两组。",
  },
  paper: {
    name: "全文", unit: "部分", auto: "按章节分区", heading: "分区",
    categories: {
      ABSTRACT: {name: "摘要", color: "#8455B5", aliases: ["SUMMARY"]},
      INTRODUCTION: {name: "引言", color: "#3777C4", aliases: ["BACKGROUND"]},
      METHODS: {...METHODS, aliases: [...METHODS.aliases, "METHODOLOGY", "PATIENTS AND METHODS", "MATERIALS & METHODS"]},
      RESULTS, DISCUSSION: {name: "讨论", color: "#167c96", aliases: []},
      CONCLUSIONS,
      OTHER: {...other, aliases: ["REFERENCES", "ACKNOWLEDGMENTS", "ACKNOWLEDGEMENTS", "APPENDIX", "SUPPLEMENTARY MATERIAL"]},
      UNASSIGNED,
    },
    sample: {
      title: "Feedback in image reading",
      text: `1. Introduction
Feedback may shape how students read images. We examined when students returned to an image.

2. Methods
We compared two reading sessions. In one session students received a hint after each image.

3. Results
Students revisited more images during sessions with hints. The number of initial views was similar.

4. Discussion
The extra visits may reflect curiosity. A longer study could test whether this pattern persists.

5. Conclusions
Hints may encourage students to review images.`,
    },
    unlabelled: {
      title: "A comparison of two reading sessions",
      text: `Previous studies have examined feedback in education.

We randomly assigned 120 students to two groups.

Recall improved by 12% in the group receiving hints.

This discrepancy may be explained by differences in attention.

In conclusion, hints may support image review.`,
    },
    zh: chineseSamples("学习反馈与图像记忆", ["一、引言", "二、研究方法", "三、研究结果", "四、讨论", "五、结论"], [
      "已有研究发现，反馈会影响学习效果。", "本研究采用问卷调查法收集数据。",
      "结果显示，提示组的正确率提高了12%。", "这一差异可能是由于两组的注意力分配不同。",
      "综上所述，提示有助于改善记忆。",
    ], true),
    hint: "章节标题独占一行，如「二、研究方法」。无标题时按空行分区。",
    placeholder: "粘贴中文或英文论文正文…\n\n一、引言\n…\n\n二、研究方法\n…\n\n三、研究结果\n…",
  },
  paragraph: {
    name: "段落", unit: "句", auto: "自动分区", heading: "句子",
    categories: {
      TOPIC: {name: "主题句", color: "#3777C4", aliases: ["TOPIC SENTENCE"]},
      CLAIM: {name: "论点", color: "#8455B5", aliases: ["ARGUMENT"]},
      EVIDENCE: {name: "证据", color: "#19866F", aliases: ["EXAMPLE"]},
      EXPLANATION: {name: "解释", color: "#D99728", aliases: ["ANALYSIS", "INTERPRETATION"]},
      TRANSITION: {name: "过渡", color: "#167c96", aliases: ["LINK"]},
      SUMMARY: {name: "总结", color: "#CB565A", aliases: ["CONCLUSION"]},
      OTHER: other, UNASSIGNED,
    },
    sample: {
      title: "Why students returned to images",
      text: `TOPIC: Students changed their viewing habits after feedback.
CLAIM: Hints may encourage a second look.
EVIDENCE: Students revisited twice as many images when hints were available.
EXPLANATION: A hint may have drawn attention to overlooked details.
SUMMARY: Feedback could therefore guide review.`,
    },
    unlabelled: {
      title: "How hints support recall",
      text: "This paragraph focuses on the role of hints in learning. We argue that hints improve recall. For example, scores rose by 20%. This suggests that cues help retrieval. In summary, hints support recall.",
    },
    hint: "根据句式、连接词和同段上下文识别写作功能，可手动调整分界。",
    zh: chineseSamples("即时反馈与纠错", ["主题句", "论点", "证据", "解释", "总结"], [
      "本段主要讨论反馈的作用。", "我们认为，及时反馈能帮助学生发现错误。",
      "例如，提示组的纠错率提高了15%。", "这说明提示能引导学生重新检查答案。",
      "总之，及时反馈有助于纠错。",
    ]),
    placeholder: "粘贴一个中文或英文段落…\n\n句子会按标点切分。也可在行首注明功能，例如「证据：…」。",
  },
};

// Do not mutate the English CLI's generated alias table or shared profiles.
for (const [mode, profile] of Object.entries(modes)) {
  profile.categories = Object.fromEntries(Object.entries(profile.categories).map(([key, info]) => {
    if (key === "UNASSIGNED") return [key, info];
    const extra = key === "OTHER" && mode === "paragraph" ? [] : chineseAliases[key] ?? [];
    return [key, {...info, aliases: [info.name, ...extra, ...info.aliases]}];
  }));
}
