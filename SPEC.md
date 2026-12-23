# PaperDNA 产品与技术规格

**v0.1 规格** · M1 离线解析和 M2 单篇阅读已实现。M3 双篇比较和 SVG 下载仍为设计目标。

[网页版](https://amanitaaa-ztx.github.io/PaperDNA/) 在浏览器内解析粘贴的英文纯文本，提供固定的虚构样例。页面只需要静态文件，不向服务器发送用户输入，也不持久保存标题或摘要。命令行 `python -m src` 可在本机读取纯文本和 XML 片段。

## 1. 读者任务与范围

读者希望知道一篇英文摘要中方法写了多少、结果在何处，以及另一篇论文怎样分配篇幅。每一项统计都能定位回原文，并能由读者手算核对。

| 首版交付 | 后续再考虑 |
| --- | --- |
| 粘贴结构化摘要、读取离线样例 | 用 PMID 在线检索及批量获取 |
| 标签分类、保留未知段落 | 模型辅助分类 |
| 单篇阅读、两篇比较和 SVG 下载 | 整个阅读库与云同步 |

不提供论文质量打分、医学建议或研究结论推断。

## 2. 阅读流程

### 2.1 M2 单篇阅读

1. **输入**　粘贴摘要或点击「使用示例」载入虚构样例。标题单独填写，留空显示「摘要 A」。输入时保留段首标签，例如 `METHODS: We compared two groups.`。
2. **生成**　点击「生成色带」，显示标题、总词数、有效段数及按原文顺序排列的色带，默认选中首段。列出需核对的未知标签。正文为空时仅显示提示。
3. **核对**　点击色块或表格中的段号，或按 Tab 进入段落选择区后用方向键切换。色带和表格同步标出选中段。阅读区展示段号、原始标签、正文、词数、占比和分类依据。按编号区分同名段落。
4. **换篇**　编辑标题或正文时立即清除旧结果和选中状态。重新生成后选中首个有效段。点击「清空」重置输入和结果。

### 2.2 M3 规划

1. **比较**　B 具有独立标题和输入。上下两行等宽，分别显示总词数。选中某一类时高亮两行对应段落，给出该类各自的合计占比。缺失时显示「未标出该类段落」，不推断研究缺失相应内容。
2. **导出**　导出一篇或两篇有效结果。输入修改后将对应位置标为待更新并暂停导出，避免误用旧图。清空 B 保留 A。

## 3. 如何确定摘要结构

### 3.1 纯文本

UTF-8 读取，统一换行符，从上到下扫描。推荐每段一行。识别「英文标题 + 半角或全角冒号 + 正文」。匹配时忽略标签大小写和首尾空白，合并多余空格。单独一行的已知标题也可开启一段。

仅在行首识别标题。带冒号的未知全大写短标题，如 `LIMITATIONS: ...`，单独建立未分类段并保留标签。短标题限 1 至 5 个由 A–Z 构成的英文单词。没有冒号时只接受单独成行的已知标题。正文中间的冒号不拆段。续行归当前段，保留段内换行。首个标题之前的文字也归未分类。

全文无标题时保留为一个未分类段并提示检查格式。空行不建段。只有标题没有正文时跳过空段并给出提示。所有正文都为空时不绘制，不计算比例。

### 3.2 XML 片段

[feedback.xml](examples/feedback.xml) 的根元素为 `Abstract`。按顺序读取直接子元素 `AbstractText` 的 `Label`、`NlmCategory` 和正文。保留内嵌标记中的文字。M1 在本地读取 UTF-8 的 `.xml` 片段。格式错误、含有 `DOCTYPE`、根元素不符或缺少直接子元素 `AbstractText` 时，命令行说明原因并以非零状态退出。

### 3.3 分类映射

优先使用 `NlmCategory` 中的五个确定类别。若值缺失、未知或为 `UNASSIGNED`，再按 `Label` 查表。两者都不可识别才归未分类。粘贴文本的标题视为 `Label`。

| 标准类别 | 中文 | 支持的英文标题 | 颜色 |
| --- | --- | --- | --- |
| BACKGROUND | 背景 | BACKGROUND、INTRODUCTION | `#3777C4` |
| OBJECTIVE | 目的 | OBJECTIVE、OBJECTIVES、AIM、PURPOSE | `#8455B5` |
| METHODS | 方法 | METHODS、METHOD、MATERIALS AND METHODS | `#D99728` |
| RESULTS | 结果 | RESULTS、RESULT、FINDINGS | `#19866F` |
| CONCLUSIONS | 结论 | CONCLUSIONS、CONCLUSION | `#CB565A` |
| UNASSIGNED | 未分类 | 无标签或其他 | `#89919C` |

原始标签与标准类别分开保存。`Label="RESULTS" NlmCategory="METHODS"` 归为方法，仍显示原始标签并提示冲突。以上同义词表是本项目的简化设计。

## 4. 数据契约与绘图原理

[feedback.txt](examples/feedback.txt) 转换后的预期对象如下。`index` 从 1 开始。网页中粘贴的文本使用 `paste`，虚构示例使用 `sample_text`。命令行将 `examples/` 内的纯文本标为 `sample_text`，其他纯文本沿用 `paste`，XML 片段标为 `sample_xml`。`basis` 可取 `NlmCategory`、`Label` 或 `unassigned`，缺失原标签存为 null。命令行传入 `--json` 可查看完整对象。

```json
{
  "title": "Feedback in image reading",
  "source": "sample_text",
  "word_count": 20,
  "sections": [
    {"index":1,"label":"OBJECTIVE","category":"OBJECTIVE","basis":"Label","text":"We studied feedback during image reading.","words":6},
    {"index":2,"label":"METHODS","category":"METHODS","basis":"Label","text":"Students received hints after each image.","words":6},
    {"index":3,"label":"RESULTS","category":"RESULTS","basis":"Label","text":"Students revisited more images.","words":4},
    {"index":4,"label":"CONCLUSIONS","category":"CONCLUSIONS","basis":"Label","text":"Feedback may guide review.","words":4}
  ],
  "warnings": []
}
```

正文按空白切分，网页与命令行以 Python 的 `len(text.split())` 为计数标准。标题、段落标签和 XML 标记不计入。`AI-assisted`、`92%` 各算一个词。单独被空格隔开的标点同样算一个词元。首版用于以空格分词的英文文本。

色带逻辑宽度 1000。每段占比是该段词数除以总词数，界面显示至多一位小数。右边界为 1000 × 截至本段的累计词数 ÷ 总词数，左边界取上一段右边界。末段恰好止于 1000。SVG 使用小数坐标，不能独立取整各段宽度。重复类别保留独立色块，只在统计汇总时合并。

示例 A 的分界为 0、300、600、800、1000。[示例 B](examples/comparison.txt) 的方法段 4 词，占 40%。A 的方法多 2 词，在摘要中的占比却低 10 个百分点。

## 5. SVG 与可读性

单篇网页的色带按比例绘制。段号、类别、词数和占比同时出现在可用键盘操作的数据表中。窄屏下长标题和原文换行，不在窄色块中挤字。用户输入按纯文本显示。

M3 计划让两篇色带以相同宽度显示，使用统一 `viewBox`。单篇文件建议名为 `paperdna.svg`，比较图为 `paperdna-comparison.svg`。导出只含标题、总词数、条带和图例。转义用户文本，不附摘要正文、脚本、远程资源或选择状态。

## 6. 验收顺序

| 阶段 | 通过条件 |
| --- | --- |
| M1 离线解析 | 文本与 XML 均为 20 词，段落顺序与类别相同，分类依据分别为 Label 和 NlmCategory |
| M2 单篇阅读 | 用键盘选择 03 段可看到结果原句，换篇后旧内容清空 |
| M3 对比导出 | 方法占比 30% 与 40%，两种 SVG 均可重新打开且文本已转义 |

回归检查包含 [无标签样例](examples/unlabeled.txt) 全灰、重复标签分别可选、空段跳过、空白输入不生成色带、`UNASSIGNED` 配合 `Label="AIM"` 归入目的、标题 `A & B < C` 下载后仍可还原。

## 7. 后续与参考

v0.2 可接入 EFetch 读取 PMID 对应的主摘要。记录缺失、无摘要、服务限制或超时时，保留离线入口。未来探索模型分类时，将模型推断与原始标签分开显示。

- [NLM · AbstractText](https://dtd.nlm.nih.gov/ncbi/pubmed/doc/out/250101/el-AbstractText.html)
- [NLM · NlmCategory](https://dtd.nlm.nih.gov/ncbi/pubmed/doc/out/240101/att-NlmCategory-c.html)
- [NCBI · E-utilities](https://www.ncbi.nlm.nih.gov/sites/books/NBK25499/)
- [开发约定](AGENTS.md) · [样例与手算](EXAMPLES.md)
