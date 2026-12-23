# PaperDNA · 看见摘要的结构

**M1 已实现**　PaperDNA 在本地解析带英文小标题的医学摘要，保留段序和原文，统计各段词数与占比。读者可以据此找到作者使用的方法、观察到的结果，以及对结果的解释。

[查看静态示例和运行说明](https://amanitaaa-ztx.github.io/PaperDNA/) · [核对四份样例](EXAMPLES.md) · [查看解析规则](SPEC.md)

## 本地运行

使用 Python 3.11 或更高版本。解析器只使用标准库。获取仓库后，以下解析命令可以断网运行。

```powershell
git clone https://github.com/Amanitaaa-ztx/PaperDNA.git
cd PaperDNA
python -m src examples/feedback.txt --title "Feedback in image reading"
python -m src examples/feedback.xml --json
```

已有本地仓库时，直接在仓库根目录运行最后两条命令。第一条解析命令输出统计和分类依据，第二条输出含原文的 UTF-8 JSON。若本机使用 `python3` 启动 Python，请替换命令中的 `python`。

要处理自己的摘要，把文件路径换成自己的 UTF-8 文本文件。标题单独传给 `--title`，每段尽量另起一行，例如 `METHODS: We compared two groups.`。只在行首识别标签，续行保留在当前段。没有可靠标签的内容保留为「未分类」。解析器不访问网络，也不写入日志。请将私人摘要和导出的 JSON 放在仓库之外。

**需要人工核对的边界**　行首的 `MRI: ...` 可能是缩写，也可能是小标题。程序将一至五个全大写英文单词加冒号视为短标题，保留未知标签并提示核对。如果 MRI 属于正文，请把它放回原句中，以免被当作标签排除在词数之外。

## 用 20 个词读懂一张图

下面是一篇为演示编写的微型摘要，题为 *Feedback in image reading*。原始输入见 [纯文本](examples/feedback.txt) 与 [XML 片段](examples/feedback.xml)。标题和段落标签不计入正文。

| 段落 | 原文 | 词数 | 占比 |
| --- | --- | ---: | ---: |
| 01 目的 · 紫 | We studied feedback during image reading. | 6 | 30% |
| 02 方法 · 琥珀 | Students received hints after each image. | 6 | 30% |
| 03 结果 · 绿 | Students revisited more images. | 4 | 20% |
| 04 结论 · 红 | Feedback may guide review. | 4 | 20% |

把第 03 段和第 04 段连着读，留意结论中的 *may*。这两个色块恰好帮助读者区分观察到的现象和作者对现象的解释。

## 已实现与后续计划

| 阶段 | 功能 | 状态 |
| --- | --- | --- |
| M1 | 本地文本与 XML 片段解析、词数、占比、累计边界、分类汇总和命令行输出 | 已实现 |
| M2 | 粘贴摘要，按段号选择色块并核对原文 | 计划中 |
| M3 | 并排比较两篇摘要，导出 SVG | 计划中 |

GitHub Pages 只展示项目介绍、固定的虚构示例和本地运行方法。网页不接收摘要。色带反映篇幅分配，结果段更长也不能证明证据更强。

## 开发与回归测试

在 Windows PowerShell 中运行以下命令。首次安装测试依赖需要访问软件包源。在 macOS 或 Linux 上将 `.\.venv\Scripts\python.exe` 替换为 `.venv/bin/python`。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest -q
```

本地基线为 Python 3.12.14 与 pytest 9.2.0。测试会对照 [规格中的 JSON](SPEC.md#4-数据契约与绘图原理) 检查字段，并核对网页与解析结果。

Pages 从 `main` 的 [docs/](docs/) 发布。更改示例或统计规则后，运行 `python -m tools.update_demo` 更新静态示例，再执行测试。该命令只读取仓库内的虚构样例 [feedback.txt](examples/feedback.txt)。其他开发约定见 [AGENTS.md](AGENTS.md)。
