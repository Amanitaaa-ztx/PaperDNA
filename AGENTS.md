# PaperDNA 开发约定

本文件适用于 PaperDNA 目录。先读 [README.md](README.md) 理解写作者的任务，再按 [SPEC.md](SPEC.md) 和 [EXAMPLES.md](EXAMPLES.md) 核对规则。M7 扩展中英文句式，结合整句和局部证据判断功能分界，保留手动校正与原有命令行契约。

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
| `docs/clauses.js`、`tests/test_clauses.py` | 句内候选分界、独立陈述判断与原文位置 |
| `docs/boundaries.js`、`docs/app.js` | 手动拆分、合并、恢复分界和对应的标注保留 |
| `docs/recognize.js`、`tests/test_recognize.py` | 分区与识别流程、线索去重、直接判断和置信度 |
| `docs/constructions.js`、`tests/test_constructions.py` | 中英文搭配、语境降权、结果与结论的区分、建议分界与继承阻断 |
| `tools/evaluate.mjs`、[评测记录](EVALUATION.md) | 用本地参考标注复核整句、篇幅及分界，输出不带摘要正文的逐句统计 |
| `docs/phrase-rules.js`、`tests/test_phrases.py` | 英文短语搭配、跨层级应用和重复计分检查 |
| `docs/context.js`、`tests/test_context.py` | 同段参考范围、推断条件及手动标注后的重算 |
| `docs/chinese.js`、`tests/test_chinese.py` | 中文分区、中英混排计量及相关测试 |
| `docs/zh-rules.js`、`tests/test_zh_rules.py` | 三个层级的中文语言线索及相关测试 |
| `docs/review.js`、`docs/export.js` | 共享的同类连续项判断、类别汇总、结构建议、TXT 报告和 SVG 色带图 |
| `tests/reader.cjs`、`tests/export.cjs` | 浏览器交互、原文定位、导出及隐私检查 |
| `tests/`、`requirements.txt` | pytest 用例与依赖，Node.js 和 Playwright 检查 |

## 保持这些行为

- 在 `src/parse.py` 维护英文摘要分类表，改动后执行 `python -m tools.update_demo`，不手改 `docs/data.js`。网页中文适配不改变命令行的英文标签、空白分词或 JSON 契约。
- 根据文稿内容自动处理简体中文、英文和混排。三个层级共用「示例语言」选项，切换时只改变预览和待载入的示例，不覆盖用户已输入的文稿，也不限制正文解析。
- 按层级隔离文稿、目标、初稿、分界和手动标注。编辑时撤下过时结果。修改正文清空自定义分界，重新审核仅保留编号、原始标签和正文均未变的手动标注。只改标题保留分界。切换分区方式或载入新示例清空分界和手动标注。
- 只在摘要和段落的「自动分区」中对无标签自然句尝试细分和上下文推断。摘要先按标签分段，含标签的段落保留续行。段落的行首标签作用于该行各句。已知标签优先，未知标签保留未分类。「按句切分」「逐行分区」仍可直接识别无标签内容。摘要「按标签分段」关闭推断。全文保留按章节或逐行分区。
- 切句和细分共用成对引号、括号的保护范围。逗号、分号、冒号及列表序号只是候选分界，核对两侧是否可独立陈述。保护数字、统计表达和引导语。保持 UTF-16 原文起止位置，含起点、不含终点。切换「分句」「整句」「段落」只改变阅读范围，定位与校正针对当前编号。
- 仅允许在有效字词间拆分，合并限同段相邻无标签项。调整或恢复分界不修改原文与总计数。重排编号时按原文起点、原始标签和正文保留未变项的手动标注，其余重新识别。
- 在摘要里比较无标点附加短语和主句的功能。确认的功能转折和手动拆分在右侧标记 `functionStart`，向前或向后都不可跨越继承。仅供预览的 `softBoundaries` 使用绝对 UTF-16 偏移，原文和统计保持不变。合并、拆分及还原须同步维护提示。
- 直接识别按类别累加中英文线索。每条规则只取首次命中。同类内范围相同或包含的命中保留高分项，同分优先较长片段。按原文位置高亮线索，展示理由和定性置信度，避免将规则强弱写成准确率。
- 保留直接判断，先应用手动标注再重算邻项。上下文只补充线索不足项，不覆盖冲突、明确标签或手动分类。参考范围限同段、每侧 3 项以内、自然句编号差不超过 2。来源仅限可参考的手动项和中高置信度直接判断，不逐项传递推断。「确认」与改标均记为手动，「还原」撤销当前覆盖并重新判断。
- 在解析出正文后确定整稿的 `countUnit`。正文含汉字时统一用字数，纯英文沿用空白分词。按累计计数绘制色带，表格、目标建议、初稿对比和导出共用统计及单位。两稿单位不同只比较占比，不计算字词数量差。
- 使用 `continues(previous, section)` 统一网页、导出色带和重复提示。同段相邻的同类无标签自动分区不画白色分隔线，重复检查只计一次，保留每项编号、定位和统计。分别提示未分类、低置信度直接识别和上下文推断，手动更改后即时刷新。
- 不向外部服务发送输入，不把文稿写入地址栏、日志、浏览器持久存储或公共样本。初稿只留标题和结构数据。TXT 区分直接识别、上下文推断与手动标注，可附推断参考编号。TXT 与 SVG 不附正文、原始标签、匹配片段或推断理由。用户文本按纯文本显示，SVG 用 DOM 构建，不嵌入脚本和外部资源。
- 网页与 SVG 都用浅色表示推断、下划线标记手动项，同时提供文字说明。表格、色块、推断来源和建议中的编号共用选中状态。保留键盘选择器，窄屏和极短色块也能用表格选段。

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
- M6 运行 `python -m pytest -q tests/test_clauses.py tests/test_phrases.py tests/test_context.py tests/test_review.py`。核对长句切分与保护范围、短语去重、上下文来源与阻断、冲突保留及重复提示。用 `node tests/reader.cjs` 核对阅读范围、定位、手动校正与分界恢复，检查改动前后原文和总计数。用 `node tests/export.cjs` 核对推断来源、手动标记、连续色带及导出隐私。

- M7 运行 `python -m pytest -q tests/test_constructions.py tests/test_clauses.py tests/test_context.py`，检验语义相近但措辞不同的句式，以及词语相同但功能不同的反例。交互测试核对建议分界预览、取消、拆分和恢复。

改动算法时同步更新规格、示例和测试。独立评测先固定规则与参考标注，再运行预测。论文正文和本地明细不入库，公开结果注明抽样范围、分母、超出类别的内容及评测局限。交付时说明实测结果与未验证环节。
