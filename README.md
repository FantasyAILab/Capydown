<div align="center">

**[Download](https://github.com/FantasyAILab/Capydown/releases/latest)** · [Website](https://fantasyailab.github.io/Capydown/) · [Changelog](./CHANGELOG.md) · [中文](./README.zh-CN.md)

<a href="./docs/assets/screenshots/01-writing.png">
  <picture>
    <source media="(max-width: 480px)" srcset="./docs/assets/brand/posters/river-portrait-en.png">
    <img src="./docs/assets/brand/posters/river-en.png" alt="Capydown · Just write. Open the full light-theme screenshot." width="100%">
  </picture>
</a>

**A free, open-source Markdown editor for desktop.**<br>
Write in local files with live formatting. Copy to WeChat or export to PDF, Word, HTML or PNG.

[![CI](https://img.shields.io/github/actions/workflow/status/FantasyAILab/Capydown/ci.yml?style=flat-square&label=CI&color=111111)](https://github.com/FantasyAILab/Capydown/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/FantasyAILab/Capydown?style=flat-square&color=242424)](https://github.com/FantasyAILab/Capydown/releases)
[![License](https://img.shields.io/github/license/FantasyAILab/Capydown?style=flat-square&color=111111)](./LICENSE)

</div>

## Download

Choose the installer for your system under **Assets** on the [latest release](https://github.com/FantasyAILab/Capydown/releases/latest).

| System | File to look for |
| --- | --- |
| macOS | Apple silicon · `arm64.dmg`<br>Intel · `x64.dmg` |
| Windows | `win-x64-setup.exe` |
| Linux | `.AppImage` or `.deb` for your architecture |

The desktop interface is currently available in Chinese only, as shown in the screenshots.

The macOS build is unsigned and has not been notarized. Windows and Linux have had less testing on physical devices. [Report an issue](https://github.com/FantasyAILab/Capydown/issues)

## Start with a folder

Open a folder you already use. Pick a `.md` file or create one with `⌘N` on Mac or `Ctrl+N` on Windows and Linux. No account or library import required.

**Edit the text in place.** Select a phrase to make it bold or add a link. Apply bold or italics across paragraphs or table cells while keeping images and table structure intact. Move the cursor into a formatted span to edit the Markdown behind it. For longer pieces, jump between headings in the outline or press <kbd>F8</kbd> to focus on one paragraph.

**Talk through an idea.** Click the microphone in the status bar to start Smart Dictation. Use macOS Dictation or press `Win + H` on Windows. When you finish, keep the transcript or ask AI to format it as Markdown. Preview the result before replacing the original.

[![Smart Dictation with the status bar microphone and options to keep the transcript or format it with AI](./docs/assets/screenshots/18-dictation.png)](./docs/assets/screenshots/18-dictation.png)

[![Markdown preview with a heading, two tasks and the option to accept the Markdown](./docs/assets/screenshots/19-dictation-preview.png)](./docs/assets/screenshots/19-dictation-preview.png)

**Find the right file.** Tabs show folder names when two drafts share a name. Right-click a title or tab to locate the file in the sidebar, reveal it in your file manager or copy its full or workspace-relative path.

**Pick up where you left off.** Each file keeps its cursor position, scroll position and undo history as you switch documents. Edits save to the original file. If another app changes it, Capydown asks before overwriting and lets you save a separate copy.

**Take the pictures with you.** Store images beside your drafts with relative links. Move the folder, share it with a collaborator or open it in another Markdown editor and the images go with it.

<details>
<summary><strong>Explore the writing tools and four themes</strong></summary>

[Outline](./docs/assets/screenshots/02-outline.png) · [Selection toolbar](./docs/assets/screenshots/15-floating-toolbar.png) · [Insert menu](./docs/assets/screenshots/16-insert-menu.png) · [Focus mode](./docs/assets/screenshots/03-focus.png)

| GitHub · Clean white | Newsprint · Warm paper |
| :---: | :---: |
| ![GitHub](./docs/assets/screenshots/01-writing.png) | ![Newsprint](./docs/assets/screenshots/05-newsprint.png) |
| **Night · Low contrast** | **Marvel · Navy and crimson** |
| ![Night](./docs/assets/screenshots/04-night.png) | ![Marvel](./docs/assets/screenshots/marvel-theme-v08.png) |

Set your font, size, line spacing and column width independently. For technical articles, paste tables, drag rows and columns, add code blocks, typeset math with KaTeX and draw diagrams with Mermaid.

</details>

## Publish to WeChat or export a file

Prefer black text on white while writing, but blue headings in the published article? Change the article theme in the preview. Your editor stays the same.

[![A local Markdown draft on the left and its styled WeChat preview on the right](./docs/assets/screenshots/06-wechat.png)](./docs/assets/screenshots/06-wechat.png)

1. Open the **WeChat preview** and choose a theme, type size and accent color.
2. Select **Copy to WeChat** and paste the formatted body into the [Official Accounts editor](https://mp.weixin.qq.com/).
3. Add the title, summary and cover, then check the images before publishing. WeChat cannot read local files. Upload them there or configure an image host in Capydown.

Send a [Word document](./docs/assets/screenshots/14-export-docx.png) to a reviewer. Export a [PDF](./docs/assets/screenshots/13-export-pdf.png) or long PNG to preserve the layout. You can also save a standalone HTML page or Markdown with YAML front matter.

<details>
<summary><strong>New in v0.10.0 · Smart Dictation, file locations and mixed selections</strong></summary>

- Click the microphone in the status bar to start Smart Dictation. Keep the transcript, or ask AI to format it as Markdown and preview the result before replacing the original.
- Tabs show folder names when two drafts share a name. Right-click a title or tab to locate the file in the sidebar, reveal it in your file manager, or copy its full or workspace-relative path.
- Apply bold or italics across paragraphs or table cells while keeping images and table structure intact.

</details>

## FAQ

**Do I need an AI key or an account?**<br>
Writing and exporting local files require neither. Your operating system handles speech recognition and may need an internet connection. Keeping the transcript requires no AI key. Only when you choose AI formatting does Capydown send the current transcript, including any text typed there, to your configured provider. Optional [proofreading](./docs/assets/screenshots/08-proofread.png) and [title and summary suggestions](./docs/assets/screenshots/09-publish-titles.png) are off by default. When you request them, article content goes to the provider you configure with your own API key.

**Where do my files go?**<br>
Files stay in the folder you choose. Capydown has no built-in cloud sync or analytics. It saves through a temporary file, keeps local recovery drafts and moves deleted files to the system Trash.

**Does Capydown post to my account?**<br>
Capydown copies formatted content to your clipboard. You review the final layout, save drafts and publish in WeChat.

<details>
<summary><strong>Keyboard shortcuts</strong></summary>

`⌘` is `Ctrl` and `⌥` is `Alt` on Windows / Linux.

| Action | Shortcut | Action | Shortcut |
| --- | --- | --- | --- |
| Open file | `⌘O` | Save As | `⇧⌘S` |
| Quick open | `⇧⌘O` | Workspace search | `⇧⌘F` |
| Command palette | `⇧⌘P` | Source mode | `⌘/` |
| Sidebar | `⇧⌘L` | WeChat Official Account preview | `⌥⌘P` |
| Copy to WeChat Official Account | `⇧⌘C` | Print | `⌘P` |
| Focus mode | `F8` | Typewriter mode | `F9` |
| Bold / Italic | `⌘B` / `⌘I` | Preferences | `⌘,` |

</details>

## Contributing

[Report an issue](https://github.com/FantasyAILab/Capydown/issues) · [Guide in Chinese](./docs/usage.md) · [Roadmap](./docs/ROADMAP.md) · [Developer docs](./docs/dev/) · [Brand assets and posters](./docs/assets/brand/posters/)

<details>
<summary><strong>Build from source</strong></summary>

Use Node.js 20+ and pnpm. Please run the tests and production build before submitting a pull request.

```bash
pnpm install
pnpm dev
pnpm test
pnpm build
```

Package with `pnpm build:mac`, `pnpm build:win` or `pnpm build:linux`. [Project structure](./CLAUDE.md) · [Website source](./website/)

</details>

[MIT license](./LICENSE) · Original copyright notice retained · Made by [Melon](https://github.com/melonlee) and [FantasyAI Lab](https://fantasyailab.com/)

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
