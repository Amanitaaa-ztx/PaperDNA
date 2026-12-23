import {categories, sample} from "./data.js";

const {METHODS, RESULTS, CONCLUSIONS, UNASSIGNED} = categories;
const other = {name: "其他", color: "#916444", aliases: []};

// Aliases map explicit headings. Language cues for unlabelled prose live in recognize.js.
export const modes = {
  abstract: {
    name: "摘要", unit: "段", auto: "自动分区", heading: "段落",
    categories, sample,
    unlabelled: {
      title: "Hints and image recall",
      text: "Little is known about the effect of hints on image review. We aimed to assess whether hints improve recall. We recruited 120 students. Accuracy increased by 12%. These findings suggest that hints may help students remember details.",
    },
    hint: "有标签时按标签分段，无标签时逐句识别写作功能。",
    placeholder: "粘贴英文摘要，可直接使用无标签的原文…\n\nWe aimed to assess whether…\nWe recruited…",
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
    hint: "章节标题单独成行，例如 2. Methods。无标题时按空行分区识别。",
    placeholder: "粘贴英文论文正文…\n\n1. Introduction\n…\n\n2. Methods\n…\n\n3. Results\n…",
  },
  paragraph: {
    name: "段落", unit: "句", auto: "按句切分", heading: "句子",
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
    hint: "逐句识别写作功能。若切分不准，可改用「逐行分区」。",
    placeholder: "粘贴一个英文段落…\n\n句子会按标点切分。也可在行首注明功能，例如 EVIDENCE: ...",
  },
};
