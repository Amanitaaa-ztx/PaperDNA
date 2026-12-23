# PaperDNA 开发约定

本文件适用于 PaperDNA 目录。先读 [README.md](README.md) 理解读者任务，再按 [SPEC.md](SPEC.md) 和 [EXAMPLES.md](EXAMPLES.md) 核对规则。M1 命令行和 M2 单篇阅读网页已实现。M3 对比和下载仍在规划中。

## 开发顺序

开始前检查已有实现与用户改动。根据用户要求决定范围，涉及 M3 时先回归验证 M1 和 M2。只要求说明或修改文档时，按该范围完成。

网页是单篇阅读的主要入口。GitHub Pages 从 `main` 的 `docs/` 发布，用户粘贴的英文纯文本在浏览器中解析，无需后端服务。Python 命令行保留离线文本和 XML 片段处理。

## 模块职责

| 位置 | 责任 |
| --- | --- |
| `src/__main__.py` | 读取本地文件，输出终端统计或 JSON |
| `src/parse.py` | 维护分类表，读取纯文本与 XML 片段，保留原文和段序 |
| `src/metrics.py` | 词数、比例、累计边界与类别汇总 |
| `docs/index.html`、`docs/style.css` | 网页结构、排版和窄屏适配 |
| `docs/app.js` | 输入与重置、色带绘制、选段和原文核对 |
| `docs/parser.js` | 按规格在浏览器中解析纯文本、计算词数和边界 |
| `tools/update_demo.py` | 从分类表和固定样例生成 `docs/data.js` |
| `examples/` | 虚构的固定演示样本 |
| `tests/` | 解析、统计、命令行、网页数据、跨语言一致性和浏览器交互测试 |
| `requirements.txt` | 已验证的测试依赖 |

命令行优先使用 Python 3.11+ 标准库，网页优先使用浏览器原生 API，测试使用 pytest。保留其他项目和已有用户文件，未经要求不发布。

## 保持这些行为

- 用论文槽位与段落编号共同定位原文。相同标签重复出现时，保留每一段。点击色块和键盘选段共用选中状态。编辑标题或摘要时立即清除旧结果，重新生成时选中首段。
- 只在 `src/parse.py` 维护分类表，不手改 `docs/data.js`。两个解析器遵循同一规格，用相同输入逐项核对。色带、表格和阅读区共用统计结果，边界直接由累计词数推导。
- 无标签正文明确表示为未分类，不根据位置、词汇或大模型擅自补标签。
- 不向外部服务发送标题和摘要，不把输入写入地址栏、日志、浏览器持久存储或公共样本。将用户内容作为纯文本显示。通过 SVG DOM 或 XML 库绘图，禁止在图中嵌入脚本和外部资源。
- 不能只靠颜色传递信息，保留段号、类别、数字和键盘选择器。不要为点击色块先引入大型前端框架。
- 仅处理本目录。首版不要求在线 PMID、自动分类和全库阅读墙。

## 开发后的检查

在项目根目录使用虚拟环境执行下列命令。更改分类表或虚构示例后先用 `python -m tools.update_demo` 更新网页数据。建议使用 Node.js 22+ 运行 `tests/test_browser_parser.py` 中的 JavaScript 比对。未安装 Node.js 时检查跳过项并说明。

```powershell
python -m pip install -r requirements.txt
python -m pytest -q
python -m src examples/feedback.txt
python -m src examples/feedback.xml --json
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

- M1 应得到 `[6, 6, 4, 4]` 共 20 词。覆盖空输入、无标签、同类重复、换行、标签冲突、空段和标点。
- M2 访问 [本地网页](http://127.0.0.1:8000/)。载入示例，按 Tab 进入段落选择区，用方向键选中 03 段，核对原句。逐段点击色块，检查表格与阅读区同步。覆盖窄屏、长标题、极短色块、清空与换篇。检查解析时无对外请求，含 HTML 的粘贴内容按原样显示。
- M3 比较 20 词与 10 词样本。用 XML 解析器重读下载的 SVG，确认边界和特殊字符，并确认不含摘要正文。手动验证可单独打开。

在已安装 Playwright 和 Chromium 的 Node.js 环境中，启动上述静态文件服务后，另开终端运行 `node tests/reader.cjs` 检查网页交互。脚本默认访问 `http://127.0.0.1:8000/`。可用环境变量 `PAPERDNA_URL` 指定其他测试地址，或用 `PAPERDNA_BROWSER` 指定本机 Chromium 系浏览器的可执行文件路径。

改动算法时同步修订规格、示例和测试。更新 README 时区分已实现和计划中功能，交付时说明实测结果及未验证环节。
