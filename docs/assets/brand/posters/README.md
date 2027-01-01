# Capydown 海报 / Posters

横图为 1600 × 900，适合 GitHub、博客和发布公告。竖图为 1080 × 1440，适合移动端分享。点击预览可查看原尺寸 PNG。

| 河岸 · River | 稿纸 · Paper | 公众号 · WeChat |
| :---: | :---: | :---: |
| [![河岸写作](./river-portrait.png)](./river-portrait.png) | [![一篇文章，一个文件](./paper-portrait.png)](./paper-portrait.png) | [![公众号排版](./press-portrait.png)](./press-portrait.png) |
| [中文横图](./river-zh.png) · [English](./river-en.png) | [中文横图](./paper-zh.png) · [English](./paper-en.png) | [中文横图](./press-zh.png) · [English](./press-en.png) |
| [中文竖图](./river-portrait.png) · [English portrait](./river-portrait-en.png) | [中文竖图](./paper-portrait.png) · [English portrait](./paper-portrait-en.png) | [中文竖图](./press-portrait.png) · [English portrait](./press-portrait-en.png) |

## 河岸 / River

README 首图。山影和芦苇围绕白色写作窗口，画面里的文章是《沿着河岸慢慢走》。

[![Capydown · 河岸](./river-zh.png)](./river-zh.png)

## 稿纸 / Paper

用稿纸叠放的形式展示保存在本地的 Markdown 文件。

[![Capydown · 稿纸](./paper-zh.png)](./paper-zh.png)

## 公众号 / WeChat

同一段文字，左边是本地原稿，右边是公众号排版预览。

[![Capydown · 公众号](./press-zh.png)](./press-zh.png)

## 源文件 / Source

[橘子温泉图标](../app-icon-1024.png) · [浅色背景字标](../logo-lockup-light.svg) · [深色背景字标](../logo-lockup-dark.svg) · [版式源文件](../src/posters/) · [截图](../../screenshots/)

在仓库根目录执行以下命令即可重新渲染十二张海报和一张预览图。需有 Chrome 和 Node.js 可加载的 `playwright-core`。中文排版在 macOS 上使用宋体与苹方，替换字体后请检查换行。

```sh
node docs/assets/brand/src/posters/render.cjs
```
