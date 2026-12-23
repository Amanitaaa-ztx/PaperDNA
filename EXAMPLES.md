# PaperDNA · 离线样例与验收

四个文件均为虚构的英文练习材料，没有真实作者、PMID 或研究数据。[打开网页版](https://amanitaaa-ztx.github.io/PaperDNA/) 即可核对三份纯文本。XML 片段用文末的命令行检查。

## 1. 一条可以手算的 DNA

点击「使用示例」载入 *Feedback in image reading*，也可以复制 [feedback.txt](examples/feedback.txt) 中的四行内容，粘贴后点击「生成色带」。标题单独填写。按空白切词，段首标签不计入词数，句号与前面的单词合为一个词。

| 段落 | 词数 | 占比 | 宽度为 1000 时的起点与终点 |
| --- | ---: | ---: | ---: |
| OBJECTIVE | 6 | 30% | 0 → 300 |
| METHODS | 6 | 30% | 300 → 600 |
| RESULTS | 4 | 20% | 600 → 800 |
| CONCLUSIONS | 4 | 20% | 800 → 1000 |

默认选中第 01 段。按 Tab 进入段落选择区，用方向键选中第 03 段。核对绿色结果段被选中，阅读区原句为 `Students revisited more images.`，原始标签为 `RESULTS`，共 4 词，占 20%。点击琥珀色的方法段，表格和原文应同步切换到第 02 段。没有背景段时不应补出背景色块。

[feedback.xml](examples/feedback.xml) 是同一内容的本地 XML 测试片段，仅含 `Abstract` 部分。两种输入的段序、正文和比例一致，总计 20 词。纯文本的分类依据为 `Label`，XML 的分类依据为 `NlmCategory`。

## 2. 替换为较短的摘要

将正文替换为 [comparison.txt](examples/comparison.txt) 的内容。旧色带、旧原文和选中状态应立即清除。标题留空，重新生成后应显示「摘要 A」，默认选中第 01 段方法。全篇 10 词，方法 4 词，结果 6 词。方法段比第一篇少 2 词，占比却从 30% 增至 40%。点击「清空」，标题、正文和结果都应清除。

## 3. 看起来相同的正文，为什么变灰了？

[unlabeled.txt](examples/unlabeled.txt) 保留第一篇的 20 个词，删除了段首标签。粘贴后生成色带，应显示一个灰色的未分类段，占比 100%，并提示检查标签。程序不会根据句子内容补出段落类别。

## 4. 故意重复标签

```text
METHODS: We read abstracts.
RESULTS: Four papers matched.
METHODS: We checked labels.
```

应保留 3 段，顺序为方法、结果、方法，每段 3 词。按类别汇总时方法共 6 词。选择第 03 段应看到 `We checked labels.`，切回第 01 段应看到 `We read abstracts.`。

## 5. 需要人工核对的标签

```text
METHODS:
LIMITATIONS: Time was short.
RESULTS: Both groups improved.
```

第一个标题没有正文，应提示并跳过。`LIMITATIONS` 是未知标签，保留原标签并归为未分类。结果段编号为 02。将正文替换为纯空白或只有标题的文本后再次生成，应显示提示且不绘制色带。

## 6. 用命令行复核

在仓库根目录运行以下命令。

```powershell
python -m src examples/feedback.txt --title "Feedback in image reading"
python -m src examples/feedback.xml --title "Feedback in image reading" --json
python -m src examples/comparison.txt
python -m src examples/unlabeled.txt
```

返回 [项目简介](README.md) · [产品规格](SPEC.md)
