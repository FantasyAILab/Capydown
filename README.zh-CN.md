<div align="center">

**[下载](https://github.com/FantasyAILab/Capydown/releases/latest)** · [官网](https://fantasyailab.github.io/Capydown/zh/) · [使用指南](./docs/usage.md) · [English](./README.md)

<a href="./docs/assets/screenshots/01-writing.png">
  <picture>
    <source media="(max-width: 480px)" srcset="./docs/assets/brand/posters/river-portrait.png">
    <img src="./docs/assets/brand/posters/river-zh.png" alt="Capydown · Just write. 点击查看浅色写作界面原图。" width="100%">
  </picture>
</a>

**Capydown 是一款开源 Markdown 桌面编辑器。**<br>
在本地写作，边写边看排版。定稿后，复制到公众号，或导出 PDF、Word 和长图。

[![CI](https://img.shields.io/github/actions/workflow/status/FantasyAILab/Capydown/ci.yml?style=flat-square&label=CI&color=111111)](https://github.com/FantasyAILab/Capydown/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/FantasyAILab/Capydown?style=flat-square&color=242424)](https://github.com/FantasyAILab/Capydown/releases)
[![License](https://img.shields.io/github/license/FantasyAILab/Capydown?style=flat-square&color=111111)](./LICENSE)

</div>

## 下载

在[最新版本](https://github.com/FantasyAILab/Capydown/releases/latest)的 **Assets** 里选择安装包。

| 系统 | 选择哪个文件 |
| --- | --- |
| macOS | Apple 芯片用 `arm64.dmg`<br>Intel 用 `x64.dmg` |
| Windows | `win-x64-setup.exe` |
| Linux | 选对应架构的 `.AppImage` 或 `.deb` |

macOS 版目前未签名、未公证。Windows 和 Linux 版的实机测试较少。[安装说明](./docs/usage.md#安装) · [反馈问题](https://github.com/FantasyAILab/Capydown/issues)

## 从第一篇文章开始

打开一个已有的文件夹，选一篇 `.md` 文章，或者按 `⌘N`（Windows / Linux 用 `Ctrl+N`）新建一篇。无需注册，也不用导入笔记库。

**直接在正文里改。** 选中文字就能加粗、插入链接。一次选中多段文字或多个表格单元格，也能一起加粗或设为斜体，保留图片和表格结构。光标移进格式标记时可以编辑源码，移开后看到排版效果。写长文时，点左侧大纲跳到某一节，按 <kbd>F8</kbd> 聚焦当前段落。

**把想法说出来。** 在光标处点底栏的麦克风，用 macOS 听写或 Windows 语音输入（`Win + H`）写下想法。说完后，可以保留原文，也可以在[智能口述](./docs/usage.md#语音输入)里点「AI 整理」。先预览 Markdown，满意再替换原文。

[![底栏麦克风与智能口述面板，可选择「保留原文」或「AI 整理」](./docs/assets/screenshots/18-dictation.png)](./docs/assets/screenshots/18-dictation.png)

[![AI 整理后的 Markdown 预览，含标题、两项待办和「采用 Markdown」按钮](./docs/assets/screenshots/19-dictation-preview.png)](./docs/assets/screenshots/19-dictation-preview.png)

**找到文件的位置。** 同名标签会显示所在目录。右键点文档标题或标签，就能在文件树中定位、在访达或文件管理器中显示，或复制完整路径和工作区相对路径。

**写到一半，随时回来。** 切换文件后，光标、滚动位置和撤销记录按文档保留。修改自动保存到原文件。若其他应用也改了这篇文章，Capydown 会在覆盖前询问，你也可以另存副本。

**把文章和素材一起带走。** 图片可以放在文章旁的文件夹里，用相对路径引用。把整个文件夹交给同事，或换一个 Markdown 编辑器，文章和配图仍能一起打开。

<details>
<summary><strong>看看大纲、编辑工具和四套主题</strong></summary>

[大纲导航](./docs/assets/screenshots/02-outline.png) · [选区工具栏](./docs/assets/screenshots/15-floating-toolbar.png) · [空行插入菜单](./docs/assets/screenshots/16-insert-menu.png) · [专注模式](./docs/assets/screenshots/03-focus.png)

| GitHub · 清爽白底 | Newsprint · 暖色纸张 |
| :---: | :---: |
| ![GitHub](./docs/assets/screenshots/01-writing.png) | ![Newsprint](./docs/assets/screenshots/05-newsprint.png) |
| **Night · 低对比深色** | **Marvel · 深蓝与绯红** |
| ![Night](./docs/assets/screenshots/04-night.png) | ![Marvel](./docs/assets/screenshots/marvel-theme-v08.png) |

编辑区的字体、字号、行距和行宽都可以单独设置。写技术文章时，可以粘贴表格、拖动行列、插入代码块，用 KaTeX 显示公式、用 Mermaid 绘制图表。

</details>

## 发到公众号，或导出文件

写作时喜欢白底黑字，发布时想用蓝色小标题？在右侧预览里换一套文章主题，左侧编辑区保持原样。

[![同一篇河岸随笔，左侧是 Markdown 原稿，右侧是公众号排版预览](./docs/assets/screenshots/06-wechat.png)](./docs/assets/screenshots/06-wechat.png)

1. 点右上角的 **公众号**，选择主题、字号和主题色。
2. 点 **复制到公众号**，把带样式的正文粘贴到[公众号后台](https://mp.weixin.qq.com/)。
3. 补上标题、摘要和封面，检查图片后再发布。公众号无法读取本地文件，图片可在后台补传，或使用已配置的图床。

要交给同事修改，可导出 [Word](./docs/assets/screenshots/14-export-docx.png)。要保留版式，可导出 [PDF](./docs/assets/screenshots/13-export-pdf.png) 或 PNG 长图。还可以生成独立 HTML 页面，或导出带文章信息的 Markdown。

<details>
<summary><strong>v0.10.0 新增 · 智能口述、文件定位、选区格式</strong></summary>

- 在光标处点底栏麦克风开始智能口述。说完后可以保留原文，也可以点「AI 整理」，先预览 Markdown，满意再替换原文。
- 同名标签会显示所在目录。右键点文档标题或标签，就能在文件树中定位、在访达或文件管理器中显示，或复制完整路径和工作区相对路径。
- 一次选中多段文字或多个表格单元格，也能一起加粗或设为斜体，保留图片和表格结构。

</details>

## 常见问题

**需要联网或配置 AI 吗？**<br>
本地写作和文件导出无需账号或 AI。语音识别由系统处理，可能需要联网。保留原文无需 AI。只有点击「AI 整理」时，才会把「本次口述」里的文字（包括在该位置键入的内容）发给你配置的服务商。可选的[发布前校对](./docs/assets/screenshots/08-proofread.png)和[标题摘要建议](./docs/assets/screenshots/09-publish-titles.png)默认关闭。主动调用时，文章内容会发送给你用自己的 API Key 配置的服务商。

**文章会同步到哪里？**<br>
Capydown 没有内置云同步，也没有统计追踪。文章就在你选的目录里。保存时先写临时文件再替换原文，保留本地恢复草稿，删除时移入系统废纸篓。

**会自动发文吗？**<br>
Capydown 负责排版和复制。你在公众号后台确认最终效果、保存草稿或发布。

<details>
<summary><strong>常用快捷键</strong></summary>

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

[完整快捷键表](./docs/usage.md#快捷键)

</details>

## 参与项目

[提交问题](https://github.com/FantasyAILab/Capydown/issues) · [更新日志](./CHANGELOG.md) · [路线图](./docs/ROADMAP.md) · [开发文档](./docs/dev/) · [品牌素材与海报](./docs/assets/brand/posters/)

<details>
<summary><strong>从源码运行</strong></summary>

需要 Node.js 20+ 和 pnpm。提交 Pull Request 前，请运行测试和构建。

```bash
pnpm install
pnpm dev
pnpm test
pnpm build
```

打包命令为 `pnpm build:mac`、`pnpm build:win` 和 `pnpm build:linux`。[项目结构](./CLAUDE.md) · [官网源码](./website/)

</details>

[MIT 许可证](./LICENSE) · 保留原项目版权声明 · 由 [Melon](https://github.com/melonlee) 和 [FantasyAI Lab](https://fantasyailab.com/) 制作

<details>
<summary><strong>Star History</strong></summary>

<a href="https://www.star-history.com/#FantasyAILab/Capydown&Date">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=FantasyAILab/Capydown&type=Date&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=FantasyAILab/Capydown&type=Date" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=FantasyAILab/Capydown&type=Date" width="600" />
 </picture>
</a>

</details>
