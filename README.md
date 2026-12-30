<div align="center">

<img src="docs/assets/brand/app-icon-1024.png" alt="Capydown Marvel comic app icon" width="148" height="148">

# Capydown

**A local-first Markdown editor with Typora-class live preview, rock-solid file safety, and publishing-ready exports.**

<p>Write in your own folders on macOS, Windows and Linux. Preview as you type, keep every draft safe, then copy to a WeChat Official Account or export HTML, PDF, Word or a PNG long image.</p>

[![CI](https://img.shields.io/github/actions/workflow/status/FantasyAILab/Capydown/ci.yml?style=flat-square&label=CI&color=111111)](https://github.com/FantasyAILab/Capydown/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/FantasyAILab/Capydown?style=flat-square&color=e23636)](https://github.com/FantasyAILab/Capydown/releases)
[![License](https://img.shields.io/github/license/FantasyAILab/Capydown?style=flat-square&color=111111)](./LICENSE)
[![Platform](https://img.shields.io/badge/platform-macOS%20%C2%B7%20Windows%20%C2%B7%20Linux-111111?style=flat-square)](#download)

**English** · [简体中文](./README.zh-CN.md) · [Website](https://fantasyailab.github.io/Capydown/) · [Download](https://github.com/FantasyAILab/Capydown/releases/latest) · [Changelog](./CHANGELOG.md) · [Roadmap](./docs/ROADMAP.md)

<img src="docs/assets/screenshots/marvel-theme-v08.png" alt="Capydown v0.8.0 in the new Marvel comic theme" width="100%">

<sub>Capydown v0.8.0 · the new Marvel comic theme</sub>

</div>

> [!NOTE]
> **Formerly LazyBox / Slothdown.** Renamed to Capydown in v0.4.0. Existing users just install the new version: on first launch the preferences, AI settings and workspace list of the previous version are copied over automatically, and your articles stay in your own folders.

## What's new in v0.8.0

v0.8.0 is a Typora-class polish release: **40 editing, safety and export improvements**, a new **Marvel comic app icon**, and a new **Marvel** dark theme.

- **Live preview** now handles Setext headings, reference links, standard footnotes, `[TOC]`, GitHub Alerts and YAML front matter consistently, and remembers each document's cursor, scroll position and undo history.
- **File safety**: atomic saves, local recovery drafts, external-change conflict resolution, Trash instead of permanent delete, and a save-before-close handshake.
- **Writing & media**: paste web pages as Markdown, configurable image folders, queued in-place image insertion, visual image resizing, table alignment, drag-to-reorder and CSV/HTML table paste, richer code blocks, offline KaTeX math and theme-aware Mermaid.
- **Workspace**: full-text search (`⇧⌘F`), a collapsible synced outline, optional spellcheck and independent editor typography.
- **Exports**: standalone responsive HTML, Word with embedded Mermaid diagrams and images, configurable PDF and native print, and full-article PNG long images.

## Download

Get the latest build from **[GitHub Releases](https://github.com/FantasyAILab/Capydown/releases/latest)**.

| OS | Package | Notes |
| --- | --- | --- |
| macOS (Apple silicon / Intel) | `Capydown-<version>-mac-arm64.dmg` / `-mac-x64.dmg` | Primary development and test platform |
| Windows 10 / 11 | `Capydown-<version>-win-x64-setup.exe` | Built automatically with each release; lightly tested |
| Linux | `Capydown-<version>-linux-<arch>.AppImage` / `.deb` | Built automatically with each release; lightly tested |

> [!IMPORTANT]
> The macOS build is **not signed or notarized** yet. If macOS says the app is "damaged" or from an unidentified developer, move it to Applications and run:
>
> ```bash
> xattr -cr /Applications/Capydown.app
> ```

## Highlights

### Typora-class live preview

- **Live preview** on CodeMirror 6: edit bold text, links and inline code in place, or switch to source mode (`⌘/`) to see the full Markdown.
- **Headings**: ATX and Setext (`===` / `---`) headings switch levels cleanly, with no leftover underlines.
- **Standard Markdown**: footnotes (`[^1]`) with hover preview and two-way jumps, reference links (`[text][id]`), a `[TOC]` table of contents, GitHub Alerts, and YAML front matter with both `---` and `...` endings.
- **Formatting that respects structure**: nested inline formats can be removed from just the selection, and mixed lists keep their checked tasks when turned into task lists.
- **Per-document sessions**: switching files keeps each document's cursor, scroll position and undo history.
- **Byte-exact files**: open, don't edit, close, and line endings, indentation and table alignment stay exactly as they were.

<img src="docs/assets/screenshots/02-outline.png" alt="Capydown outline sidebar beside the live preview" width="100%">

### Bulletproof file safety

- **Atomic saves** write to a temporary file and replace the original, with local recovery drafts.
- **External changes** are detected before autosave; choose to reload, keep your version or save a copy.
- **Save before close**: the window waits for the last save to finish, and stays open if saving fails.
- **Trash, not delete**: removing a file or folder moves it to the system Trash.
- **Safe file operations**: moving or copying onto an existing name asks before replacing; renaming keeps the original extension; cancelling an import never clears the current article.
- **Open and Save As**: native dialogs for `⌘O` and `⇧⌘S`.

### Rich writing and media

- **Paste from the web**: rich HTML is converted to clean Markdown; plain-text paste stays available.
- **Images**: configurable local image folder, migration of references when a document moves, queued in-place insertion for async uploads, batch upload as a single undoable change, and visual resizing with a full-size viewer. Dropped Markdown files and attachments open or link safely.
- **Tables**: left / center / right column alignment, context shortcuts, drag-to-reorder rows and columns, and pasting HTML tables or quoted CSV/TSV.
- **Code blocks**: language picker, one-click copy, line numbers and an independent wrap toggle.
- **Math & diagrams**: offline KaTeX math in the editor and in HTML, PDF and Word exports; Mermaid diagrams re-render when you switch themes.

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/15-floating-toolbar.png" alt="Floating formatting toolbar"><p align="center"><sub>Select text and the formatting toolbar appears</sub></p></td>
    <td width="50%"><img src="docs/assets/screenshots/16-insert-menu.png" alt="Insert menu on an empty line"><p align="center"><sub>The "+" insert menu on an empty line</sub></p></td>
  </tr>
</table>

### Themes and workspace

- **Four built-in themes**: GitHub, Newsprint, Night and the new **Marvel** comic dark theme, optionally following the system dark mode.
- **Independent editor typography**: font, size, line height and content width for the writing canvas, separate from WeChat Official Account styling.
- **Workspace full-text search** (`⇧⌘F`) with hit context and jump-to-match; **quick open** (`⇧⌘O`) lists only matching files.
- **Collapsible outline** that stays in sync with scrolling and the cursor.
- **Optional system spellcheck** that skips code, links and math.
- **Focus mode** (`F8`), **typewriter mode** (`F9`) and a **command palette** (`⇧⌘P`).

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/05-newsprint.png" alt="Newsprint theme"><p align="center"><sub>Newsprint</sub></p></td>
    <td width="50%"><img src="docs/assets/screenshots/04-night.png" alt="Night theme"><p align="center"><sub>Night</sub></p></td>
  </tr>
  <tr>
    <td><img src="docs/assets/screenshots/01-writing.png" alt="GitHub theme"><p align="center"><sub>GitHub</sub></p></td>
    <td><img src="docs/assets/screenshots/marvel-theme-v08.png" alt="Marvel theme"><p align="center"><sub>Marvel · new in v0.8.0</sub></p></td>
  </tr>
</table>

### WeChat Official Account publishing and Pro exports

<img src="docs/assets/screenshots/06-wechat.png" alt="WeChat Official Account preview panel" width="100%">

- **WeChat Official Account preview** (`⌥⌘P`) renders the article as it will appear in WeChat, with three article themes, adjustable typography and custom CSS. **Copy to WeChat Official Account** (`⇧⌘C`) puts inline-styled HTML on the clipboard.
- **Standalone HTML**: responsive export that keeps clickable external links and heading anchors.
- **Word (.docx)**: heading styles, lists, tables, embedded images, Mermaid diagrams rendered as images, and a summary of anything that had to be simplified.
- **PDF & print**: native print (`⌘P`) and PDF export with remembered paper size, orientation, margins, headers and page numbers.
- **PNG long image**: export the whole article as one image, with scale options and splitting for very long articles.

<table>
  <tr>
    <td width="58%"><img src="docs/assets/screenshots/13-export-pdf.png" alt="Exported PDF"></td>
    <td width="42%"><img src="docs/assets/screenshots/14-export-docx.png" alt="Exported Word document"></td>
  </tr>
</table>

## Two optional AI helpers

AI is off until you bring your own API key (BYOK), and only runs when you ask.

- **Pre-publish proofreading** flags typos, grammar, punctuation and repeated words. Accept or ignore each suggestion; one `⌘Z` undoes the lot. Code, links and front matter are never touched.
- **Titles + summary** suggests 3–5 titles and a short summary in the publish dialog.

> **Privacy**: article text goes straight from your computer to the provider you chose, only when you start a proofread or ask for titles. Capydown has no server of its own.

## Local first

- Articles are plain `.md` files on your disk; any folder can be a workspace. No account, no cloud sync.
- Images live in a folder beside the document, so the whole folder works in Git, a cloud drive or another Markdown editor.
- After installing, Capydown registers as an "Open With" handler for Markdown files without taking over the default app.
- No analytics or tracking.

## Shortcuts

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

## FAQ

**I use Slothdown or LazyBox — what do I need to do?** Nothing. On first launch the new version copies the preferences, AI settings and workspace list of your most recent old version into its new profile and keeps the old one. Your articles are unaffected.

**Images disappear after pasting into WeChat?** WeChat cannot read files on your computer. Re-upload them in the backend, or configure an image host so new images are uploaded on paste.

**Do I need AI?** No. Writing, formatting, copying and every export work without it.

**How is it different from doocs/md?** The WeChat Official Account formatting comes from [doocs/md](https://github.com/doocs/md). Capydown wraps it in a local-first desktop editor with live preview, workspaces, file safety, proofreading and exports.

## Development

Requires Node.js 20+ and pnpm.

```bash
pnpm install
pnpm dev          # dev mode with hot reload
pnpm build        # production build
pnpm test         # unit tests (Vitest)
pnpm build:mac    # package; also build:win / build:linux
```

Stack: Electron · Vue 3 · electron-vite · TypeScript · CodeMirror 6 · Pinia · Tailwind / UnoCSS. See [CLAUDE.md](./CLAUDE.md) and [docs/dev/](./docs/dev/). Website: <https://fantasyailab.github.io/Capydown/> (source in [`website/`](./website/), auto-deployed to GitHub Pages).

## Contributing

Issues and pull requests are welcome. Please run `pnpm test` and `pnpm build` before submitting.

## Acknowledgements

- [doocs/md](https://github.com/doocs/md) — Markdown rendering and WeChat Official Account formatting; Capydown is a fork
- [electron-vite](https://github.com/alex8088/electron-vite)
- [CodeMirror](https://codemirror.net/)
- [KaTeX](https://katex.org/)
- Sample photos in screenshots from [Unsplash](https://unsplash.com/)

## License

[MIT](./LICENSE), retaining the original copyright notice.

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
  <sub>The icon is a capybara coiled into a capital C — the C of Capydown — drawn in Marvel comic style</sub>
  <br>
  <sub>Capydown · Made by <a href="https://github.com/melonlee">Melon</a> · <a href="https://fantasyailab.com/">FantasyAI Lab</a></sub>
</div>
