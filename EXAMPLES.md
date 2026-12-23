# PaperDNA · 离线样例与验收

四个文件均为虚构的英文练习材料，没有真实作者、PMID 或研究数据。在仓库根目录运行以下命令可核对 M1 的结果。段落选择和双篇交互属于后续验收。

```powershell
python -m src examples/feedback.txt --title "Feedback in image reading"
python -m src examples/feedback.xml --title "Feedback in image reading" --json
python -m src examples/comparison.txt
python -m src examples/unlabeled.txt
```

## 1. 一条可以手算的 DNA

以 *Feedback in image reading* 为题，读取 [feedback.txt](examples/feedback.txt) 中的四行内容。标题留在正文之外。按空白切词，段首标签不计入词数，句号与前面的单词合为一个词。

| 段落 | 词数 | 占比 | 宽度为 1000 时的起点与终点 |
| --- | ---: | ---: | ---: |
| OBJECTIVE | 6 | 30% | 0 → 300 |
| METHODS | 6 | 30% | 300 → 600 |
| RESULTS | 4 | 20% | 600 → 800 |
| CONCLUSIONS | 4 | 20% | 800 → 1000 |

M1 的 JSON 结果中，第 3 段的正文为 `Students revisited more images.`。M2 将支持按编号选择段落。没有背景段时不应补出背景色块。

[feedback.xml](examples/feedback.xml) 是同一内容的本地 XML 测试片段，仅含 `Abstract` 部分。两种输入的段序、正文和比例一致，总计 20 词。纯文本的分类依据为 `Label`，XML 的分类依据为 `NlmCategory`。

## 2. 一长一短两篇并排

第二篇用 [comparison.txt](examples/comparison.txt)。方法 4 词，结果 6 词，总计 10 词。方法段比第一篇少 2 词，占比却从 30% 增至 40%。M3 验收时，两条带应占满同一宽度，保留各自总词数。篇幅差异不代表研究效果的差异。

## 3. 看起来相同的正文，为什么变灰了？

[unlabeled.txt](examples/unlabeled.txt) 与第一篇意思完全相同，保留了 20 个词，但删除了段首标签。预期为一个未分类段，占比 100%。这能帮助理解分类信息来自哪里。后续如果引入自动分类，可以拿此样例比较机器判断和已知分段。

## 4. 故意重复标签

```text
METHODS: We read abstracts.
RESULTS: Four papers matched.
METHODS: We checked labels.
```

应保留 3 段，顺序为方法、结果、方法，每段 3 词。按类别汇总时方法共 6 词。M2 验收时，选择最后一段应定位到最后一句。

返回 [项目简介](README.md) · [产品规格](SPEC.md)
