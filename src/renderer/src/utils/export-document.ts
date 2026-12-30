/**
 * 通用 HTML 和 PDF 导出：按当前编辑器主题（GitHub / Newsprint；Night 导出为浅色）排版，
 * Typora 式字体与版式、灰阶代码高亮、表格、本地图片（data URL）、mermaid（SVG）。
 * 生成的是一个完整、自包含、不含脚本的 HTML 文档，供浏览器或隐藏打印窗口使用。
 */
import DOMPurify from 'dompurify'
import hljs from 'highlight.js'
import { Marked } from 'marked'
import { renderMermaid } from './mermaid'
import { stripFrontMatter } from '../../../shared/front-matter'
import { type IndexedHeading, markedToc } from '../../../shared/marked-toc'
import { markedMath } from '../../../shared/math'
import { markedFootnotes } from '../../../shared/marked-footnotes'
import markedAlert from './MDAlert'
import { mathStyles, screenCss } from './export-html'
import { loadLocalImage } from './local-image'

export type PrintTheme = 'github' | 'newsprint'

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

const SANS = `'Open Sans', 'Clear Sans', 'Helvetica Neue', Helvetica, Arial, 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans CJK SC', 'Source Han Sans SC', 'Microsoft YaHei', sans-serif`
const SERIF = `'PT Serif', Georgia, 'Times New Roman', 'Source Han Serif SC', 'Noto Serif CJK SC', 'Noto Serif SC', 'Songti SC', STSong, SimSun, serif`
const MONO = `'SF Mono', Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace`

function documentCss(theme: PrintTheme): string {
  const serif = theme === 'newsprint'
  const font = serif ? SERIF : SANS
  const size = serif ? '11pt' : '10.5pt'
  const lh = serif ? 1.8 : 1.7
  return `
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; background: #fff; color: ${serif ? '#222' : '#333'}; font-family: ${font}; font-size: ${size}; line-height: ${lh}; word-wrap: break-word; text-align: ${serif ? 'justify' : 'left'}; }
h1, h2, h3, h4, h5, h6 { font-family: ${font}; color: #111; font-weight: ${serif ? 700 : 600}; line-height: 1.4; margin: 1.4em 0 0.6em; break-after: avoid; page-break-after: avoid; break-inside: avoid; }
h1 { font-size: 2em; ${serif ? '' : 'padding-bottom: 0.3em; border-bottom: 1px solid #eee;'} margin-top: 0.4em; }
h2 { font-size: 1.5em; ${serif ? '' : 'padding-bottom: 0.3em; border-bottom: 1px solid #eee;'} }
h3 { font-size: 1.25em; }
h4 { font-size: 1em; }
h5 { font-size: 0.875em; }
h6 { font-size: 0.85em; color: #777; }
p { margin: 0.8em 0; orphans: 3; widows: 3; }
a { color: inherit; text-decoration: underline; text-decoration-color: rgba(0,0,0,0.35); text-underline-offset: 2px; }
strong { color: #111; }
ul, ol { padding-left: 1.8em; margin: 0.8em 0; }
li { margin: 0.25em 0; }
li > p { margin: 0.3em 0; }
li.task-list-item { list-style: none; }
li.task-list-item input { margin: 0 0.4em 0 -1.3em; vertical-align: middle; }
blockquote { margin: 1em 0; padding: 0 1em; color: ${serif ? '#5f5f5c' : '#777'}; border-left: 4px solid ${serif ? '#cfcfca' : '#ddd'}; ${serif ? 'font-style: italic;' : ''} }
hr { height: 1px; border: 0; background: #e2e2e2; margin: 1.6em 0; }
code { font-family: ${MONO}; font-size: 0.88em; background: #f3f3f3; border-radius: 3px; padding: 0.1em 0.35em; }
pre { font-family: ${MONO}; font-size: 8.8pt; line-height: 1.55; background: #f8f8f8; border: 1px solid #eee; border-radius: 4px; padding: 0.8em 1em; white-space: pre-wrap; word-break: break-all; break-inside: avoid; page-break-inside: avoid; margin: 1em 0; text-align: left; }
pre code { background: none; padding: 0; font-size: inherit; border-radius: 0; }
table { border-collapse: collapse; margin: 1em 0; width: auto; max-width: 100%; break-inside: auto; text-align: left; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
th, td { border: 1px solid #ddd; padding: 0.4em 0.8em; }
th { background: #f6f6f6; font-weight: 600; color: #111; }
tbody tr:nth-child(2n) td { background: #fbfbfb; }
img { max-width: 100%; height: auto; display: block; margin: 0.8em auto; break-inside: avoid; page-break-inside: avoid; }
p > img:only-child { margin: 0 auto; }
.lb-mermaid { text-align: center; margin: 1em 0; break-inside: avoid; page-break-inside: avoid; }
.lb-mermaid svg { max-width: 100%; height: auto; }
.lb-missing-image { color: #999; font-style: italic; }
/* 灰阶代码高亮（与编辑区一致） */
.hljs-keyword, .hljs-selector-tag, .hljs-literal, .hljs-built_in { color: #111; font-weight: 600; }
.hljs-string, .hljs-regexp, .hljs-attr { color: #6b6b6b; }
.hljs-comment, .hljs-quote { color: #a8a8a8; font-style: italic; }
.hljs-number, .hljs-symbol { color: #444; }
.hljs-title, .hljs-function, .hljs-section { color: #222; font-weight: 600; }
.hljs-type, .hljs-class { color: #333; }
.hljs-meta, .hljs-doctag { color: #8a8a8a; }
.hljs-tag, .hljs-name { color: #222; }
.hljs-property, .hljs-variable, .hljs-params { color: #555; }
.hljs-emphasis { font-style: italic; }
.hljs-strong { font-weight: 700; }
`
}

// mermaid 源码不放进属性里：DOMPurify 会删掉含 "-->" 的属性值（防 mXSS），改为按序号取
let pendingMermaid: string[] = []

const exportMarked = new Marked({
  gfm: true,
  renderer: {
    heading({ depth, tokens, id }: IndexedHeading) {
      return `<h${depth}${id ? ` id="${id}"` : ''}>${this.parser.parseInline(tokens)}</h${depth}>\n`
    },
    code({ text, lang }) {
      const language = (lang || '').trim().split(/\s+/)[0].toLowerCase()
      if (language === 'mermaid') {
        pendingMermaid.push(text)
        return `<div class="lb-mermaid" data-index="${pendingMermaid.length - 1}"></div>\n`
      }
      const valid = language && hljs.getLanguage(language) ? language : ''
      const body = valid ? hljs.highlight(text, { language: valid }).value : escapeHtml(text)
      return `<pre><code class="hljs${valid ? ` language-${valid}` : ''}">${body}</code></pre>\n`
    },
  },
}, markedFootnotes, markedToc, markedMath, markedAlert())

export interface PrintDocumentOptions {
  markdown: string
  theme: PrintTheme
  /** 解析相对图片路径的目录（文档所在目录） */
  baseDir: string
  title: string
}

export function parsePrintMarkdown(markdown: string) {
  pendingMermaid = []
  const raw = exportMarked.parse(stripFrontMatter(markdown), { async: false })
  return { raw, mermaidSources: pendingMermaid }
}

export function buildPrintHtml(opts: PrintDocumentOptions): Promise<string> {
  return buildDocumentHtml(opts, '')
}

export function buildStandaloneHtml(opts: PrintDocumentOptions): Promise<string> {
  return buildDocumentHtml(opts, screenCss)
}

export function buildPngHtml(opts: PrintDocumentOptions, wechatHtml?: string): Promise<string> {
  const css = wechatHtml === undefined ? screenCss : `
    body { padding: 16px; margin: 0; background: white; color: #333; font: 16px/1.6 sans-serif; }
    * { box-sizing: border-box; }
    img, svg { max-width: 100%; }
  `
  return buildDocumentHtml(opts, css + `
    * { animation: none !important; transition: none !important; }
    body { overflow-wrap: anywhere; }
    pre, pre code { display: block !important; white-space: pre-wrap !important; word-break: break-all; }
    table { display: table; table-layout: fixed; width: 100%; }
    th, td { overflow-wrap: anywhere; padding: .35em; }
  `, wechatHtml)
}

async function buildDocumentHtml(opts: PrintDocumentOptions, layout: string, wechatHtml?: string): Promise<string> {
  const { raw, mermaidSources } = wechatHtml === undefined
    ? parsePrintMarkdown(opts.markdown) : { raw: wechatHtml, mermaidSources: [] }
  // Mermaid in the WeChat preview uses foreignObject for node labels.
  const clean = wechatHtml === undefined
    ? DOMPurify.sanitize(raw)
    : DOMPurify.sanitize(raw, { ADD_TAGS: ['foreignObject'] })
  const doc = new DOMParser().parseFromString(`<body>${clean}</body>`, 'text/html')

  // 本地图片 → data URL（隐藏窗口里加载 file:// 相对路径不可靠，也避免打印窗口读任意本地文件）
  await Promise.all(Array.from(doc.querySelectorAll('img')).map(async (img) => {
    img.removeAttribute('loading')
    img.removeAttribute('srcset')
    const src = img.getAttribute('src') || ''
    try {
      const url = await loadLocalImage(src, opts.baseDir)
      if (url) {
        img.setAttribute('src', url)
        return
      }
    }
    catch {
      // 读取失败：下面换成占位文字
    }
    const span = doc.createElement('span')
    span.className = 'lb-missing-image'
    span.textContent = `[图片无法加载：${img.getAttribute('alt') || src}]`
    img.replaceWith(span)
  }))

  // mermaid → SVG（按顺序渲染，mermaid 不支持并发）
  for (const el of Array.from(doc.querySelectorAll<HTMLElement>('.lb-mermaid'))) {
    const code = mermaidSources[Number(el.getAttribute('data-index'))] ?? ''
    el.removeAttribute('data-index')
    try {
      el.innerHTML = await renderMermaid(code, 'neutral')
    }
    catch {
      el.outerHTML = `<pre><code>${escapeHtml(code)}</code></pre>`
    }
  }

  // 任务列表的勾选框在打印里保持只读外观
  doc.querySelectorAll('li > input[type="checkbox"]').forEach(cb => cb.parentElement?.classList.add('task-list-item'))

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: https: http:; style-src 'unsafe-inline'; font-src data:">
<title>${escapeHtml(opts.title)}</title>
<style>${wechatHtml === undefined ? documentCss(opts.theme) : ''}${layout}</style>
${mathStyles(clean)}
</head>
<body>
${doc.body.innerHTML}
</body>
</html>`
}

/** Word accepts raster images. Keep the source as the key so a failed diagram
 * cannot shift the remaining pictures onto the wrong fences. */
export async function renderWordDiagrams(markdown: string): Promise<Record<string, string>> {
  const diagrams: Record<string, string> = Object.create(null)
  if (!/mermaid/i.test(markdown)) return diagrams
  for (const code of new Set(parsePrintMarkdown(markdown).mermaidSources)) {
    try {
      const svg = await renderMermaid(code, 'neutral')
      const root = new DOMParser().parseFromString(svg, 'text/html').querySelector('svg')
      if (!root) continue
      const { width, height } = root.viewBox.baseVal
      if (!(width > 0 && height > 0)) continue
      const scale = Math.min(2, 4096 / Math.max(width, height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
      root.setAttribute('width', String(canvas.width))
      root.setAttribute('height', String(canvas.height))
      root.style.maxWidth = 'none'
      const image = new Image()
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(root))}`
      await image.decode()
      const context = canvas.getContext('2d')
      if (!context) continue
      context.drawImage(image, 0, 0)
      diagrams[code] = canvas.toDataURL('image/png')
    }
    catch {
      // The Word builder retains the source and reports every missing diagram.
    }
  }
  return diagrams
}
