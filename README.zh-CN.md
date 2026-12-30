<div align="center">

<img src="docs/assets/brand/app-icon-1024.png" alt="Capydown 漫威漫画风应用图标" width="148" height="148">

# Capydown

**本地优先的 Markdown 编辑器：Typora 级实时预览、稳妥的文件安全，以及可直接发布的导出。**

<p>在 macOS、Windows 和 Linux 上，把文章留在自己的文件夹里。边写边预览，草稿始终安全；定稿后可以复制到公众号，也可以导出 HTML、PDF、Word 或 PNG 长图。</p>

[![CI](https://img.shields.io/github/actions/workflow/status/FantasyAILab/Capydown/ci.yml?style=flat-square&label=CI&color=111111)](https://github.com/FantasyAILab/Capydown/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/FantasyAILab/Capydown?style=flat-square&color=e23636)](https://github.com/FantasyAILab/Capydown/releases)
[![License](https://img.shields.io/github/license/FantasyAILab/Capydown?style=flat-square&color=111111)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-macOS%20%C2%B7%20Windows%20%C2%B7%20Linux-111111?style=flat-square)](#下载)

[English](./README.md) · **简体中文** · [官网](https://fantasyailab.github.io/Capydown/zh/) · [下载](https://github.com/FantasyAILab/Capydown/releases/latest) · [使用指南](./docs/usage.md) · [更新日志](./CHANGELOG.md) · [路线图](./docs/ROADMAP.md)

<img src="docs/assets/screenshots/marvel-theme-v08.png" alt="Capydown v0.8.0 的全新漫威漫画风主题" width="100%">

<sub>Capydown v0.8.0 · 全新 Marvel（漫威）漫画风主题</sub>

</div>

> [!NOTE]
> **原名 LazyBox / Slothdown**，从 v0.4.0 起改名为 Capydown。老用户直接安装新版即可：第一次启动时，上一个版本的偏好设置、AI 配置和工作区列表会自动带过来，文章本来就在你自己的文件夹里。

## v0.8.0 新变化

v0.8.0 是一次对标 Typora 的打磨版本：**40 项编辑、安全与导出改进**，全新的**漫威漫画风应用图标**，以及全新的 **Marvel（漫威）**深色主题。

- **实时预览**：Setext 标题、引用式链接、标准脚注、`[TOC]`、GitHub 提示块和 YAML Front Matter 的处理保持一致，并记住每篇文档的光标、滚动位置和撤销历史。
- **文件安全**：原子保存、本地恢复草稿、外部修改冲突处理、删除移入废纸篓、关闭前等待保存完成。
- **写作与媒体**：网页富文本粘贴转 Markdown、可配置图片目录、异步插图排队原位替换、图片可视化调整尺寸、表格对齐与拖拽重排、CSV/HTML 表格粘贴、更完整的代码块、离线 KaTeX 公式、随主题刷新的 Mermaid。
- **工作区**：全文搜索（`⇧⌘F`）、可折叠并同步的大纲、可选拼写检查、独立的编辑区排版设置。
- **导出**：独立的响应式 HTML、嵌入 Mermaid 图表和图片的 Word、可配置的 PDF 与原生打印、整篇文章 PNG 长图。

## 下载

到 **[GitHub Releases](https://github.com/FantasyAILab/Capydown/releases/latest)** 下载最新版本。

| 系统 | 安装包 | 说明 |
| --- | --- | --- |
| macOS（Apple 芯片 / Intel） | `Capydown-<版本>-mac-arm64.dmg` / `-mac-x64.dmg` | 主要开发与测试平台 |
| Windows 10 / 11 | `Capydown-<版本>-win-x64-setup.exe` | 随版本自动构建，实机测试较少 |
| Linux | `Capydown-<版本>-linux-<架构>.AppImage` / `.deb` | 随版本自动构建，实机测试较少 |

> [!IMPORTANT]
> macOS 安装包**没有签名和公证**。首次打开如果提示「已损坏」或「无法验证开发者」，把应用拖进「应用程序」后在终端执行：
>
> ```bash
> xattr -cr /Applications/Capydown.app
> ```

## 亮点

### Typora 级实时预览

- **实时预览**基于 CodeMirror 6：在粗体、链接和行内代码中直接编辑，也可以切到源代码模式（`⌘/`）查看完整的 Markdown。
- **标题**：ATX 与 Setext（`===` / `---`）标题都能干净地切换级别，不会残留底线。
- **标准 Markdown**：脚注（`[^1]`）支持悬停预览和双向跳转；支持引用式链接（`[text][id]`）、正文 `[TOC]` 目录、GitHub 提示块，以及以 `---` 或 `...` 结束的 YAML Front Matter。
- **尊重结构的格式操作**：嵌套的行内格式可以只取消选中部分；混合列表转为任务列表时保留已勾选状态。
- **按文档保存现场**：切换文件后，每篇文档的光标、滚动位置和撤销历史都会保留。
- **文件原样保存**：打开、不改、关闭，换行符、缩进和表格对齐都保持原样。

<img src="docs/assets/screenshots/02-outline.png" alt="Capydown 大纲侧边栏与实时预览" width="100%">

### 稳妥的文件安全

- **原子保存**：先写入临时文件再替换原文件，并保留本地恢复草稿。
- **外部修改检测**：自动保存前检查磁盘版本，可选择重新载入、保留当前内容或另存副本。
- **关闭前保存**：窗口会等待最后一次保存完成；保存失败时保持打开。
- **删除进废纸篓**：删除文件或文件夹时移入系统废纸篓，而不是永久删除。
- **安全的文件操作**：移动或复制遇到同名文件时先询问；重命名保留原扩展名；取消导入不会清空当前文章。
- **打开与另存为**：`⌘O` 和 `⇧⌘S` 调用原生对话框。

### 丰富的写作与媒体

- **从网页粘贴**：富文本 HTML 会转换成干净的 Markdown，也保留纯文本粘贴。
- **图片**：可配置本地图片目录；移动文档时可迁移引用；异步上传排队并在原位置替换；批量传图作为一次可撤销的修改；支持可视化调整尺寸和查看大图。拖入 Markdown 文件或附件时会安全地打开或插入链接。
- **表格**：列左 / 中 / 右对齐、上下文快捷键、拖拽重排行列，以及粘贴 HTML 表格或带引号的 CSV/TSV。
- **代码块**：语言选择、一键复制、行号和独立的折行开关。
- **公式与图表**：编辑区和 HTML、PDF、Word 导出都支持离线 KaTeX 公式；切换主题时 Mermaid 图表会重新渲染。

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/15-floating-toolbar.png" alt="选区浮动格式条"><p align="center"><sub>选中文字，浮动格式条出现</sub></p></td>
    <td width="50%"><img src="docs/assets/screenshots/16-insert-menu.png" alt="空行插入菜单"><p align="center"><sub>空行左侧的「+」插入菜单</sub></p></td>
  </tr>
</table>

### 主题与工作区

- **四套内置主题**：GitHub、Newsprint、Night，以及全新的 **Marvel（漫威）**漫画风深色主题，可跟随系统深色模式。
- **独立的编辑区排版**：写作画布的字体、字号、行高和版心宽度可单独设置，与公众号排版互不影响。
- **工作区全文搜索**（`⇧⌘F`）：显示命中上下文并跳转到匹配处；**快速打开**（`⇧⌘O`）只列出匹配的文件。
- **可折叠大纲**：随滚动和光标同步当前标题。
- **可选的系统拼写检查**：自动跳过代码、链接和公式。
- **专注模式**（`F8`）、**打字机模式**（`F9`）和**命令面板**（`⇧⌘P`）。

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/05-newsprint.png" alt="Newsprint 主题"><p align="center"><sub>Newsprint</sub></p></td>
    <td width="50%"><img src="docs/assets/screenshots/04-night.png" alt="Night 主题"><p align="center"><sub>Night</sub></p></td>
  </tr>
  <tr>
    <td><img src="docs/assets/screenshots/01-writing.png" alt="GitHub 主题"><p align="center"><sub>GitHub</sub></p></td>
    <td><img src="docs/assets/screenshots/marvel-theme-v08.png" alt="Marvel 漫威主题"><p align="center"><sub>Marvel（漫威）· v0.8.0 新增</sub></p></td>
  </tr>
</table>

### 公众号发布与专业导出

<img src="docs/assets/screenshots/06-wechat.png" alt="公众号预览面板" width="100%">

- **公众号预览**（`⌥⌘P`）按公众号的实际效果渲染文章，提供三套文章主题、可调排版和自定义 CSS。**复制到公众号**（`⇧⌘C`）把内联样式的 HTML 写入剪贴板。
- **独立 HTML 导出**：响应式排版，保留可点击的外链和标题锚点。
- **Word（.docx）**：标题样式、列表、表格、嵌入图片，Mermaid 图表转为图片，并汇总需要降级处理的内容。
- **PDF 与打印**：原生打印（`⌘P`）；PDF 导出可设置纸张、方向、页边距、页眉页脚和页码，并记住上次选择。
- **PNG 长图**：把整篇文章导出为一张图片，可选倍率，超长文章可分段切图。

<table>
  <tr>
    <td width="58%"><img src="docs/assets/screenshots/13-export-pdf.png" alt="导出的 PDF"></td>
    <td width="42%"><img src="docs/assets/screenshots/14-export-docx.png" alt="导出的 Word 文档"></td>
  </tr>
</table>

## 两个可选的 AI 帮手

AI 默认关闭，需要你自己的 API Key（BYOK），并且只在你主动使用时运行。

- **发布前校对**：检查错别字、语病、标点和重复用词。逐条接受或忽略，一次 `⌘Z` 即可全部还原。代码、链接和 Front Matter 不会被改动。
- **标题 + 摘要**：在发布对话框里拟 3～5 个标题和一段简短摘要。

> **隐私**：只有在你主动校对或拟标题时，文章内容才会从你的电脑直接发给你选择的服务商。Capydown 没有自己的服务器。

## 本地优先

- 文章就是硬盘上的 `.md` 文件，任意文件夹都可以作为工作区；没有账号，没有云同步。
- 图片保存在文档旁边的文件夹里，整个文件夹可以放进 Git、网盘，或用其他 Markdown 编辑器打开。
- 安装后，Capydown 会登记为 Markdown 文件的「打开方式」，但不会抢占默认应用。
- 没有统计和追踪。

## 快捷键

macOS 下的 `⌘` 在 Windows / Linux 上是 `Ctrl`，`⌥` 是 `Alt`。

| 操作 | 快捷键 | 操作 | 快捷键 |
| --- | --- | --- | --- |
| 打开文件 | `⌘O` | 另存为 | `⇧⌘S` |
| 快速打开 | `⇧⌘O` | 工作区搜索 | `⇧⌘F` |
| 命令面板 | `⇧⌘P` | 源代码模式 | `⌘/` |
| 侧边栏 | `⇧⌘L` | 公众号预览 | `⌥⌘P` |
| 复制到公众号 | `⇧⌘C` | 打印 | `⌘P` |
| 专注模式 | `F8` | 打字机模式 | `F9` |
| 加粗 / 斜体 | `⌘B` / `⌘I` | 偏好设置 | `⌘,` |

## 常见问题

**我用的是 Slothdown / LazyBox，要做什么？** 什么都不用做。第一次启动时，新版会把最近一个旧版本的偏好设置、AI 配置和工作区列表复制到新的配置目录，旧目录保留。文章不受影响。

**复制到公众号后图片不见了？** 公众号后台读不到你电脑上的本地图片。到后台重新上传，或者先配置图床，之后粘贴的图片会直接上传。

**不配置 AI 能用吗？** 可以。写作、排版、复制到公众号和所有导出都不需要 AI。

**和 doocs/md 有什么区别？** 公众号排版能力来自 [doocs/md](https://github.com/doocs/md)。Capydown 在此之上提供本地优先的桌面编辑器：实时预览、工作区、文件安全、发布前校对和多种导出。

## 开发

需要 Node.js 20+ 与 pnpm。

```bash
pnpm install
pnpm dev          # 开发模式（热更新）
pnpm build        # 构建
pnpm test         # 单元测试（Vitest）
pnpm build:mac    # 打安装包；另有 build:win / build:linux
```

技术栈：Electron · Vue 3 · electron-vite · TypeScript · CodeMirror 6 · Pinia · Tailwind / UnoCSS。项目结构见 [CLAUDE.md](./CLAUDE.md)，设计记录见 [docs/dev/](./docs/dev/)。

官网：**<https://fantasyailab.github.io/Capydown/zh/>**（源码在 [`website/`](./website/)，推送到 main 后由 GitHub Pages 自动发布）。

## 参与贡献

欢迎 Issue 和 Pull Request。提交前请运行 `pnpm test` 与 `pnpm build`。

## 致谢

- [doocs/md](https://github.com/doocs/md)：Markdown 渲染与公众号排版能力，Capydown 由它 fork 而来
- [electron-vite](https://github.com/alex8088/electron-vite)
- [CodeMirror](https://codemirror.net/)
- [KaTeX](https://katex.org/)
- 截图中的配图来自 [Unsplash](https://unsplash.com/)

## 许可证

[MIT](./LICENSE)，保留原项目的版权声明。

## Star History

<a href="https://www.star-history.com/#FantasyAILab/Capydown&Date">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=FantasyAILab/Capydown&type=Date&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=FantasyAILab/Capydown&type=Date" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=FantasyAILab/Capydown&type=Date" width="600" />
 </picture>
</a>

<br><br>

<div align="center">
  <img src="docs/assets/brand/app-icon-1024.png" width="40" alt="">
  <br>
  <sub>图标是一只盘成大写 C 的卡皮巴拉——Capydown 的 C——以漫威漫画风格绘制</sub>
  <br>
  <sub>Capydown · Made by <a href="https://github.com/melonlee">Melon</a> · <a href="https://fantasyailab.com/">FantasyAI Lab</a></sub>
</div>
