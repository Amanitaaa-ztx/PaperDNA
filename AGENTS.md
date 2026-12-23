# PaperDNA 开发约定

本文件适用于 PaperDNA 目录。先读 [README.md](README.md) 理解写作者的任务，再按 [SPEC.md](SPEC.md) 和 [EXAMPLES.md](EXAMPLES.md) 核对规则。M5 将网页版的三层级审核扩展到简体中文和中英混排，保留英文解析、识别及原有命令行契约。

## 开发范围

先检查已有实现与用户改动，按用户要求决定范围。只处理本项目，保留已有文件和其他项目，未经要求不发布。网页以浏览器原生 API 在本地完成审核，GitHub Pages 从 `main` 的 `docs/` 发布。保持无后端、无 AI 模型的运行方式。命令行使用 Python 3.11+ 标准库处理离线摘要。

## 模块职责

| 位置 | 责任 |
| --- | --- |
| `src/parse.py`、`src/metrics.py`、`src/__main__.py` | 摘要分类表、文本与 XML 解析、统计和命令行输出 |
| `examples/`、`tools/update_demo.py` | 固定的虚构摘要与生成网页数据的脚本 |
| `docs/index.html`、`docs/style.css`、`docs/app.js` | 页面、状态、选段定位、标注、目标与初稿对比 |
| `docs/modes.js` | 三种层级的中文别名与中英文示例，英文摘要复用生成的 `docs/data.js` |
| `docs/parser.js`、`docs/units.js` | 摘要解析、累计边界，以及章节、句子和逐行分区 |
| `docs/recognize.js`、`tests/test_recognize.py` | 网页语言特征识别、依据与置信度及其回归测试 |
| `docs/chinese.js`、`tests/test_chinese.py` | 中文分区、中英混排计量及相关测试 |
| `docs/zh-rules.js`、`tests/test_zh_rules.py` | 三个层级的中文语言线索及相关测试 |
| `docs/review.js`、`docs/export.js` | 类别汇总、结构建议、TXT 报告和 SVG 色带图 |
| `tests/`、`requirements.txt` | pytest 用例与依赖，Node.js 和 Playwright 检查 |

## 保持这些行为

- 在 `src/parse.py` 维护英文摘要分类表，改动后执行 `python -m tools.update_demo`，不手改 `docs/data.js`。网页中文适配不改变命令行的英文标签、空白分词或 JSON 契约。
- 根据文稿内容自动处理简体中文、英文和混排。三个层级共用「示例语言」选项，切换时只改变预览和待载入的示例，不覆盖用户已输入的文稿，也不限制正文解析。
- 按层级隔离文稿、目标和初稿。用编号与原文位置定位分区，重复标签各自可选。编辑时撤下过时结果。同一分区方式下，仅保留编号、原始标签和正文均未变的手动标注。
- 摘要默认「自动分区」。先识别行首标签和同一行内的中文标签，未标注的开头或整份无标签摘要再按句切分。保留「按标签分段」供用户关闭推断，兼容现有命令行标签解析与 JSON 契约。
- 仅对无标签内容运行中英文规则。已知标签优先，未知标签保留为未分类。线索不足或冲突时不强制赋类。展示匹配短语、理由和定性置信度，避免将规则强弱写成准确率。「确认」与改标都属于手动标注，优先于自动判断。「还原」应恢复最初的类别及依据。
- 在解析出正文后确定整稿的 `countUnit`。正文含汉字时统一用字数，纯英文沿用空白分词。按累计计数绘制色带，表格、目标建议、初稿对比和导出共用统计及单位。两稿单位不同只比较占比，不计算字词数量差。
- 不向外部服务发送输入，不把文稿写入地址栏、日志、浏览器持久存储或公共样本。初稿只留标题和结构数据。TXT 与 SVG 不附正文、原始标签或命中的原文片段。用户文本按纯文本显示，SVG 用 DOM 构建，不嵌入脚本和外部资源。
- 保留编号、类别、数字及键盘选择器。表格、色块和建议中的编号共用选中状态。窄屏和极短色块也能用表格选段。

## 开发后的检查

在项目根目录使用 Python 虚拟环境执行以下命令。建议安装 Node.js 22+，以便 pytest 同时检查网页解析、分区和审核规则。核对测试跳过项。

```powershell
python -m pip install -r requirements.txt
python -m pytest -q
python -m src examples/feedback.txt
python -m src examples/feedback.xml --json
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

另开终端，在已安装 Playwright 和 Chromium 的 Node.js 环境中运行以下命令。

```powershell
node tests/reader.cjs
node tests/export.cjs
```

交互测试默认访问 [本地网页](http://127.0.0.1:8000/)，可用环境变量 `PAPERDNA_URL` 指定测试地址。两个脚本均可用 `PAPERDNA_BROWSER` 指定 Chromium 系浏览器的可执行文件路径。导出测试独立运行，无需网页服务。

- M1 核对文本与 XML 同为 `[6, 6, 4, 4]` 共 20 词。覆盖空输入、未知或重复标签、换行、分类冲突、空段和标点。
- M2 键盘选择 03 段，核对结果原句。检查逐段点击、窄屏、长标题、极短色块、换稿、清空和输入中的 HTML 按原样显示。
- M3 按 [样例](EXAMPLES.md) 核验三个层级、分区方式、手动标注保留条件、原文定位、篇幅目标和初稿对比。检查断网可操作，TXT 与 SVG 不含正文，SVG 可独立打开，标题特殊字符可还原。
- M4 运行 `python -m pytest -q tests/test_recognize.py` 核对英文规则。比较自动分区与按标签分段，覆盖标签优先、未知标签、冲突和线索不足、依据与置信度、确认、改标及还原。检查导出不含命中的短语。
- M5 运行 `python -m pytest -q tests/test_chinese.py tests/test_zh_rules.py`。首次进入各层级时预览中文无标签示例，输入框应为空。检查中英文「标签示例」和「无标签示例」的载入、切换示例语言时的文稿保留、中文分区和原文定位、混排计量、不同单位下的对比与导出。

改动算法时同步更新规格、示例和测试。交付时说明实测结果与未验证环节。
