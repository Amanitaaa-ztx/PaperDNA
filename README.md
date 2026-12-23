# PaperDNA · 看见摘要的结构

**[打开 PaperDNA 网页版](https://amanitaaa-ztx.github.io/PaperDNA/)** · [核对四份样例](EXAMPLES.md) · [查看解析规则](SPEC.md)

粘贴英文医学摘要，就能看到各段的词数和占比。色带保留原文顺序，颜色表示段落类别，长度表示词数占比。点击任意一段，可以核对作者使用的方法、观察到的结果或对结果的解释。

## 在浏览器中读一篇摘要

1. 在网页中点击「使用示例」体验虚构样例，或粘贴自己的英文摘要。标题单独填写，留空时显示「摘要 A」。
2. 建议每段另起一行，保留英文标签，例如 `METHODS: We compared two groups.`。点击「生成色带」，查看总词数、有效段数和各段占比。
3. 点击色块或表格中的段号，也可以按 Tab 进入段落选择区后用方向键切换。阅读区显示原始标签、正文、词数、占比和分类依据。
4. 编辑标题或正文会清除旧结果，重新生成后从首段开始。点击「清空」可重置输入和结果。

网页在浏览器内完成解析，无需安装 Python。PaperDNA 不上传或持久保存输入的标题和摘要。网页只接收纯文本，XML 片段可用下方的命令行读取。

## 用 20 个词读懂色带

网页示例 *Feedback in image reading* 有 [纯文本](examples/feedback.txt) 和 [XML 片段](examples/feedback.xml) 两种版本。标题和段落标签不计入正文。

| 段落 | 原文 | 词数 | 占比 |
| --- | --- | ---: | ---: |
| 01 目的 · 紫 | We studied feedback during image reading. | 6 | 30% |
| 02 方法 · 琥珀 | Students received hints after each image. | 6 | 30% |
| 03 结果 · 绿 | Students revisited more images. | 4 | 20% |
| 04 结论 · 红 | Feedback may guide review. | 4 | 20% |

先选第 03 段，再选第 04 段。前一句报告了学生的行为，后一句中的 *may* 提示读者，这是一种可能的解释。篇幅长短不能证明证据强弱。

**留意未分类段落。** 程序只识别行首标签，续行保留在当前段。无标签的正文和未知标签段落显示为灰色。像 `MRI: ...` 这样的全大写缩写也可能被识别为未知短标题。如果 MRI 属于正文，请将它放回原句中，以免被排除在词数之外。

## 已实现与后续计划

| 阶段 | 功能 | 状态 |
| --- | --- | --- |
| M1 | 本地文本与 XML 片段解析、词数、占比、累计边界、分类汇总和命令行输出 | 已实现 |
| M2 | 网页粘贴单篇摘要，点击色带或用键盘选段核对原文 | 已实现 |
| M3 | 并排比较两篇摘要，导出 SVG | 计划中 |

## 可选的本地运行方式

使用 Python 3.11 或更高版本。若已下载仓库，直接在仓库根目录执行解析命令。

```powershell
git clone https://github.com/Amanitaaa-ztx/PaperDNA.git
cd PaperDNA
python -m src examples/feedback.txt --title "Feedback in image reading"
python -m src examples/feedback.xml --json
```

命令行解析只用标准库，可以断网运行。把文件路径换成自己的 UTF-8 文件即可。默认输出统计和分类依据，`--json` 还会输出原文。请将私人摘要和导出的 JSON 放在仓库之外。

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

测试会对照 [规格中的 JSON](SPEC.md#4-数据契约与绘图原理) 检查字段。建议安装 Node.js 22 或更高版本，让 pytest 一并核对浏览器解析器和 Python 的结果。没有 Node.js 时会跳过这项检查。

要验证网页交互，请先启动本地网页，在安装了 Playwright 和 Chromium 的环境中另开终端运行 `node tests/reader.cjs`。自定义浏览器路径和测试地址见 [开发后的检查](AGENTS.md#开发后的检查)。

GitHub Pages 从 `main` 分支的 [docs/](docs/) 发布。更改分类表或虚构示例后，运行 `python -m tools.update_demo` 重新生成网页数据，再执行测试。其他开发约定见 [AGENTS.md](AGENTS.md)。
