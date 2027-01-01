import { isolateHistory } from '@codemirror/commands'
import type { EditorView } from '@codemirror/view'

interface ImageDetails {
  src: string
  alt: string
  title?: string
}

const presets = [25, 50, 75, 100] as const
type Width = typeof presets[number] | null

function attribute(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

/** Use authored attributes, never the preview's resolved data URL. */
export function imageSyntax(source: string, width: Width, markdown?: ImageDetails, keepHtml = false): string {
  const attrs = new Map<string, string>()
  if (markdown) {
    const unescape = (text: string) => text.replace(/\\([\\[\]"()])/g, '$1')
    attrs.set('src', unescape(markdown.src))
    attrs.set('alt', unescape(markdown.alt))
    if (markdown.title) attrs.set('title', unescape(markdown.title))
    if (width === null) return source
  }
  else {
    const template = document.createElement('template')
    template.innerHTML = source
    const img = template.content.firstElementChild
    if (img?.localName !== 'img' || template.content.childElementCount !== 1) return source
    for (const attr of Array.from(img.attributes)) attrs.set(attr.name, attr.value)
  }
  const src = attrs.get('src')
  if (!src) return source
  if (width === null && !keepHtml) {
    const alt = (attrs.get('alt') ?? '').replace(/[\\[\]]/g, '\\$&')
    const title = attrs.get('title')?.replace(/[\\"]/g, '\\$&')
    const url = /[\s()]/.test(src) ? '<' + src.replaceAll('>', '%3E').replaceAll('<', '%3C') + '>' : src
    return '![' + alt + '](' + url + (title ? ' "' + title + '"' : '') + ')'
  }
  attrs.delete('width')
  attrs.delete('height')
  const styles = (attrs.get('style') ?? '').split(';').map(s => s.trim())
    .filter(s => s && !/^(?:width|height)\s*:/i.test(s))
  if (width !== null) styles.push('width: ' + width + '%')
  if (styles.length) attrs.set('style', styles.join('; ') + ';')
  else attrs.delete('style')
  return '<img ' + Array.from(attrs, ([key, value]) => key + '="' + attribute(value) + '"').join(' ') + ' />'
}

function previewImage(img: HTMLImageElement) {
  if (!img.getAttribute('src')) return
  const dialog = document.createElement('dialog')
  dialog.className = 'lb-image-lightbox'
  dialog.setAttribute('role', 'dialog')
  dialog.setAttribute('aria-label', img.alt || '图片预览')
  const full = document.createElement('img')
  full.src = img.src
  full.alt = img.alt
  full.title = '点击切换原图大小'
  full.onclick = () => full.classList.toggle('is-original')
  const close = document.createElement('button')
  close.type = 'button'
  close.textContent = '×'
  close.setAttribute('aria-label', '关闭图片预览')
  close.onclick = () => dialog.close()
  dialog.onclick = event => { if (event.target === dialog) dialog.close() }
  dialog.onclose = () => dialog.remove()
  dialog.append(full, close)
  document.body.append(dialog)
  dialog.showModal()
}

export function imageControls(
  view: EditorView, root: HTMLElement, img: HTMLImageElement, source: string,
  markdown?: ImageDetails, afterSource = false,
) {
  root.classList.add('cm-image-controls')
  // The positioned inline-block wraps the image. Resolve percentages against
  // the containing paragraph/cell instead of the image's intrinsic width.
  const width = img.style.width || img.getAttribute('width')
  if (!markdown && width?.endsWith('%')) {
    root.style.width = width
    img.style.width = '100%'
  }
  if (!afterSource) root.dataset.imageLength = String(source.length)
  const toolbar = document.createElement('span')
  toolbar.className = 'cm-image-toolbar'
  toolbar.setAttribute('role', 'group')
  toolbar.setAttribute('aria-label', '图片大小和预览')
  if (!markdown) {
    root.addEventListener('mouseenter', () => {
      const grid = root.closest('.cm-lp-html-grid')
      if (!grid) return
      // A control strip across a thumbnail would consume its click target.
      const bounds = grid.getBoundingClientRect()
      const box = root.getBoundingClientRect()
      const roomAtRight = bounds.right - box.right >= toolbar.offsetWidth
      toolbar.style.left = roomAtRight && box.height <= 2 * toolbar.offsetHeight
        ? '100%' : Math.min(0, bounds.right - box.left - toolbar.offsetWidth) + 'px'
      toolbar.style.top = !roomAtRight && box.height <= 2 * toolbar.offsetHeight ? '100%' : '0'
    })
  }
  toolbar.onmousedown = (event) => {
    event.preventDefault()
    event.stopPropagation()
  }
  function button(label: string, title: string, action: () => void) {
    const el = document.createElement('button')
    el.type = 'button'
    el.title = title
    el.setAttribute('aria-label', title)
    el.dataset.label = label
    el.onclick = event => {
      event.stopPropagation()
      action()
    }
    toolbar.append(el)
  }
  function resize(width: Width) {
    if (!root.isConnected || view.state.readOnly) return
    const from = view.posAtDOM(root) - (afterSource ? source.length : 0)
    const to = from + source.length
    if (from < 0 || view.state.doc.sliceString(from, to) !== source) return
    // Markdown image syntax inside an HTML table would become literal text.
    const insert = imageSyntax(source, width, markdown, !!root.closest('.cm-lp-html-cell, [data-href]'))
    if (insert !== source) view.dispatch({ changes: { from, to, insert }, annotations: isolateHistory.of('full') })
    view.focus()
  }
  if (!view.state.readOnly) {
    for (const width of presets)
      button(width + '%', '宽度 ' + width + '%', () => resize(width))
    button('原始', '恢复原始大小', () => resize(null))
  }
  button('预览', '查看大图', () => previewImage(img))
  root.append(toolbar)
}
