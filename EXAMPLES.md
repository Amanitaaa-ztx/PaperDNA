# PaperDNA · 样例与验收

[打开网页版](https://amanitaaa-ztx.github.io/PaperDNA/) 选择审核层级。首次进入每一层级时，输入框为空，结果区预览无标签示例。点击「标签示例」或「无标签示例」可填入对应稿件并直接审核。以下材料均为虚构练习，没有真实作者、PMID 或研究数据。网页只接收纯文本，XML 片段用文末的命令行检查。

## 1. 摘要结构与原文定位

选择「摘要结构」，保留默认的「自动分区」。点击「标签示例」载入 *Feedback in image reading* 或粘贴 [feedback.txt](examples/feedback.txt) 并点击「审核结构」。总计 20 词，标题和标签不计入正文。各段都有已知标签，切换到「按标签分段」后统计应保持一致。

| 段落 | 词数 | 占比 | 宽度为 1000 时的起点与终点 |
| --- | ---: | ---: | ---: |
| OBJECTIVE | 6 | 30% | 0 → 300 |
| METHODS | 6 | 30% | 300 → 600 |
| RESULTS | 4 | 20% | 600 → 800 |
| CONCLUSIONS | 4 | 20% | 800 → 1000 |

默认选中第 01 段。按 Tab 进入段落选择区，用方向键选中第 03 段。核对绿色结果段被选中，阅读区原句为 `Students revisited more images.`，原始标签为 `RESULTS`，共 4 词，占 20%。点击「定位原文」，输入框应只选中这句话。点击琥珀色的方法段，表格和原文应同步切换到第 02 段。没有背景段时不应补出背景色块。

[feedback.xml](examples/feedback.xml) 是同一内容的本地 XML 测试片段，仅含 `Abstract` 部分。两种输入的段序、正文和比例一致，总计 20 词。纯文本的分类依据为 `Label`，XML 的分类依据为 `NlmCategory`。

## 2. 篇幅目标、初稿与导出

1. 使用上述 20 词摘要，在「设置篇幅目标」中将方法下限设为 35%，上限留空。应用后应提示方法占比低于目标。通过提示旁的编号核对第 02 段。
2. 点击「暂存初稿」。将正文换成 [comparison.txt](examples/comparison.txt)，标题留空，重新审核。当前稿应显示「摘要 A」，共 10 词。方法 4 词，结果 6 词。方法比初稿少 2 词，占比从 30% 上升到 40%，增加 10 个百分点，已达到下限。
3. 将当前稿标题改为 `A & B < C` 并重新审核。点击「导出」，分别下载 TXT 和 SVG。核对两稿的标题和篇幅统计，确认没有正文。SVG 应能独立打开，标题中的特殊字符显示正确。
4. 点击「移除初稿」，应只剩当前稿。点击「清空」，当前稿与初稿均移除，目标仍保留。可在下一次审核时清除目标。

## 3. 无标签摘要、确认与改标

在「摘要结构」中点击「无标签示例」。*Hints and image recall* 共 37 词，按句切成 5 项。每项都应显示高置信度。

| 编号 | 类别 | 词数 | 可核对的表达 |
| --- | --- | ---: | --- |
| 01 | 背景 | 11 | `Little is known` |
| 02 | 目的 | 8 | `We aimed to` |
| 03 | 方法 | 4 | `We recruited`、`120 students` |
| 04 | 结果 | 4 | `increased by 12%` |
| 05 | 结论 | 10 | `These findings suggest`、`may help` |

选中第 03 句 `We recruited 120 students.`，核对研究操作和样本规模两条线索。

1. 点击「确认」，类别不变，来源改为手动。点击「还原」，应回到原先的自动判断。
2. 为测试改标，将这句暂时标为结果。核对色带和类别汇总已变，详情仍可核对最初的自动判断和置信度。
3. 保持分区方式不变，仅把第 05 句中的 `may` 换成 `might`，重新审核后第 03 项的手动标注应保留。再将第 03 句中的 `120` 改为 `130`，重新审核后原手动分类不应沿用。
4. 下载文本报告，核对分类来源和置信度。文件中不应出现 `We recruited` 等原文片段。

再粘贴 [unlabeled.txt](examples/unlabeled.txt)。这是另一份 20 词材料，删除了第 1 节示例的段首标签。「自动分区」和「按句切分」都应得到 4 句，依次为目的（中）、方法（中）、未分类、结论（中）。第 03 句没有足够的语言线索，需人工核对。「按标签分段」关闭推断，应得到一个未分类段，占比 100%，与命令行一致。

## 4. 全文章节

切换到「全文章节」，点击「标签示例」。引言、方法、结果、讨论、结论依次为 15、15、15、15、7 词，共 67 词。通过建议中的编号对读结果与讨论。

将 `2. Methods` 改为 `## 2.1 Materials and Methods`，仍应识别为方法。点击「无标签示例」载入 *A comparison of two reading sessions*。共 40 词，按空行分为 5 部分，分别为 7、8、9、9、7 词。依次识别为引言、方法、结果、讨论、结论，置信度均为高。第 04 部分的 `may be explained by` 提示作者正在解释发现。

把全文替换为下列内容，空行分出两个部分。第一部分中的普通换行不分区。

```text
We read two papers.
We compared their methods.

Both teams reported results.
```

## 5. 段落内部

选择「段落内部」并点击「标签示例」。主题句、论点、证据、解释、总结依次为 7、6、10、9、5 词，共 37 词。选中证据句，点击「定位原文」核对句子。

点击「无标签示例」载入 *How hints support recall*。共 33 词，5 句依次为 10、6、6、6、5 词。依次识别为主题句、论点、证据、解释、总结，置信度均为高。选择第 03 句，核对 `For example` 引出的例子。再粘贴下列带标签的文本。

```text
CLAIM: Feedback helped.
EVIDENCE: Dr. Lee measured 3.5 seconds. The group repeated the task.
```

按句切分应得到 3 句，后两句沿用同一行的证据标签。切换为「逐行分区」后应得到 2 项。不同层级的文稿和目标应互不影响。刷新页面后，用户输入、初稿和目标均应清除。

## 6. 重复标签与空段

回到「摘要结构」，使用「按标签分段」。

```text
METHODS: We read abstracts.
RESULTS: Four papers matched.
METHODS: We checked labels.
```

应保留 3 段，顺序为方法、结果、方法，每段 3 词。按类别汇总时方法共 6 词。选择第 03 段应看到 `We checked labels.`，切回第 01 段应看到 `We read abstracts.`。

再用下列摘要核对空段与未知标签。

```text
METHODS:
LIMITATIONS: Time was short.
RESULTS: Both groups improved.
```

第一个标题没有正文，应提示并跳过。`LIMITATIONS` 是未知标签，保留原标签并归为未分类。结果段编号为 02。将正文替换为纯空白或只有标题的文本后再次审核，应显示提示且不绘制色带。

## 7. 冲突、低置信度与标签优先

在摘要层级选择「自动分区」，粘贴以下内容。前两句没有标签，应分别识别。后两行分别有已知和未知标签。

```text
We aimed to assess its effect and we recruited 120 students. Accuracy was 92%.
RESULTS: We recruited 120 students.
LIMITATIONS: Accuracy increased by 12%.
```

- 第 01 句同时交代目的和方法。方法 6 分，目的 5 分，分差过小，应提示冲突并保留未分类。
- 第 02 句报告了测量值，结果 3 分，置信度低。应提示优先核对。
- 第 03 项的标签 `RESULTS` 优先于招募用语，应保留为结果。
- 第 04 项的 `LIMITATIONS` 是未知标签，应保留未分类，不能被定量变化的表达覆盖。

切换到「段落内部」，单独粘贴 `However, the situation remains complex.`。句首的转折词为过渡提供 3 分线索，置信度低，可核对后确认或改标。

## 8. 用命令行复核

在仓库根目录运行以下命令。

```powershell
python -m src examples/feedback.txt --title "Feedback in image reading"
python -m src examples/feedback.xml --title "Feedback in image reading" --json
python -m src examples/comparison.txt
python -m src examples/unlabeled.txt
```

返回 [项目简介](README.md) · [产品规格](SPEC.md)
