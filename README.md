# PaperDNA · 论文结构审核

**[打开网页版](https://amanitaaa-ztx.github.io/PaperDNA/)** · [用虚构样例试一遍](EXAMPLES.md) · [查看审核规则](SPEC.md)

写英文论文时，可以用 PaperDNA 核对方法在摘要里占了多少篇幅，结果与讨论如何衔接，或段落中有哪些句子提供了证据。色带按原文顺序排列，颜色表示写作功能，长度表示词数占比。点击色块即可回到原文。

**当前版本为 M3。** 在 M1 离线解析与 M2 单篇阅读的基础上，网页版扩展到三个审核层级，支持手动标注、篇幅目标、初稿对比和导出。审核在浏览器内完成，无需账号、后端或 AI 模型。

## 从自己的文稿开始

| 审核层级 | 输入与分区 | 可核对的问题 |
| --- | --- | --- |
| 摘要结构 | 每段另起一行，如 `METHODS: We compared two groups.` 无标签时可按句切分 | 结论对应哪一项结果？ |
| 全文章节 | 保留独立的章节标题，如 `2. Methods` | 方法、结果和讨论的篇幅如何分配？ |
| 段落内部 | 粘贴一个英文段落，按句切分。行首可写 `CLAIM:`、`EVIDENCE:` 等标签 | 哪些句子提出论点、列出证据或解释发现？ |

1. 选择层级，粘贴正文或点击「使用示例」。标题单独填写。点击「审核结构」查看色带和类别汇总。分区不准确时，可手动换行并选择「逐行分区」。
2. 点击色块、表格行或建议旁的编号核对原文。也可按 Tab 进入表格，再用方向键选段。灰色表示未分类。用「标注为」指定类别，「还原」恢复原始分类，「定位原文」选中输入框中的相应文字。
3. 在「审核建议」中查看标签、顺序、重复和对应关系。可通过「设置篇幅目标」为当前层级的各类内容填写占比上下限，留空表示不限。建议仅供核对写作结构，无法评价研究质量。

## 比较修改并导出

点击「暂存初稿」，再修改文稿并重新审核。初稿只保留标题和结构数据，无法用它恢复正文。相同分区方式下，只有编号、原始标签和正文都未变化的分区才保留手动标注。

例如，将 [20 词摘要](examples/feedback.txt) 暂存为初稿，再用 [10 词摘要](examples/comparison.txt) 审核。方法从 6 词减为 4 词，占比却从 30% 升至 40%，增加了 10 个百分点。

「导出」可下载文本报告（TXT）和色带图（SVG）。文件包含标题与统计，有初稿时附带对比，均不含正文。分享前请核对标题是否适合公开。

**保存范围**　三个层级的输入相互独立。网页不上传或持久保存文稿。「移除初稿」只取消对比，「清空」移除当前层级的文稿和初稿，保留篇幅目标。刷新页面会清除所有层级的临时数据，请另行保存正文。

## 可选的本地运行方式

使用 Python 3.11 或更高版本。若已下载仓库，直接在仓库根目录执行解析命令。

```powershell
git clone https://github.com/Amanitaaa-ztx/PaperDNA.git
cd PaperDNA
python -m src examples/feedback.txt --title "Feedback in image reading"
python -m src examples/feedback.xml --json
```

命令行只解析摘要，使用 Python 标准库，可以断网运行。把文件路径换成自己的 UTF-8 文件即可。默认输出统计和分类依据，`--json` 还会输出原文。请将私人摘要和导出的 JSON 放在仓库之外。

要在本机预览网页，请从仓库根目录启动静态文件服务，再访问 [本地网页](http://127.0.0.1:8000/)。用 Ctrl+C 停止服务。

```powershell
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

## 开发与回归测试

在 Windows PowerShell 中运行以下命令。首次安装测试依赖需要访问软件包源。在 macOS 或 Linux 上将 `.\.venv\Scripts\python.exe` 替换为 `.venv/bin/python`。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest -q
```

测试会对照 [规格中的 JSON](SPEC.md#4-数据契约与绘图原理) 核验解析结果。建议安装 Node.js 22+，以运行浏览器解析器、分区与审核规则的测试。缺少 Node.js 时相关用例会跳过。

要验证网页交互和导出，请先启动上述本地网页，另开终端，在已安装 Playwright 与 Chromium 的 Node.js 环境中运行以下命令。

```powershell
node tests/reader.cjs
node tests/export.cjs
```

GitHub Pages 从 `main` 的 [docs/](docs/) 发布。开发与自定义测试地址见 [AGENTS.md](AGENTS.md)。
