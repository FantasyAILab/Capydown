import type { EditorState } from '@codemirror/state'
import { ensureSyntaxTree } from '@codemirror/language'
import { htmlLinkDestination } from './html-preview'
import { escapeCellText } from './markdown-utils'

function literal(value: string) {
  return value.replace(/\s+/g, ' ').replace(/[\\`*_[\]~]/g, '\\$&').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function destination(value: string | null) {
  return htmlLinkDestination(value)?.replace(/[\s()<>"']/g, ch => '%' + ch.charCodeAt(0).toString(16).toUpperCase())
}

function code(value: string, block: boolean, language = '') {
  const longest = value.match(/`+/g)?.reduce((max, run) => Math.max(max, run.length), 0) ?? 0
  const fence = '`'.repeat(Math.max(block ? 3 : 1, longest + 1))
  if (block)
    return fence + language + '\n' + value.replace(/\n$/, '') + '\n' + fence
  const pad = /^`|`$|^ .* $/.test(value) ? ' ' : ''
  return fence + pad + value + pad + fence
}

function wrap(text: string, mark: string) {
  const value = text.trim()
  return value ? text.replace(value, () => mark + value + mark) : text
}

function clipboardFragment(html: string): DocumentFragment {
  const template = document.createElement('template')
  template.innerHTML = html
  const root = template.content
  for (const el of root.querySelectorAll('script,style,head,title,iframe,object,embed,svg,math,template,noscript,[hidden]'))
    el.remove()
  return root
}

function tableRows(table: Element, read: (cell: Element) => string): string[][] {
  return Array.from(table.querySelectorAll('tr')).filter(row => row.closest('table') === table).map(row =>
    Array.from(row.children).filter(cell => /^(TH|TD)$/.test(cell.tagName)).map(read))
}

/** Read just the first grid, without carrying over clipboard markup or styles. */
export function htmlTableCells(html: string): string[][] | null {
  if (!/<table\b/i.test(html)) return null
  const table = clipboardFragment(html).querySelector('table')
  if (!table) return null
  for (const br of table.querySelectorAll('br')) br.replaceWith('\n')
  for (const block of table.querySelectorAll('p, div')) block.append('\n')
  const rows = tableRows(table, cell => (cell.textContent ?? '').trim()
    .replace(/</g, '&lt;').replace(/>/g, '&gt;'))
  return rows.some(row => row.length) ? rows : null
}

/** Read an inert fragment, emitting only text and explicitly supported formatting. */
export function htmlToMarkdown(html: string): string | null {
  if (!html.trim()) return null
  const root = clipboardFragment(html)
  if (root.querySelector('.monaco-editor,.xterm,.terminal,[data-vscode-editor],pre > span[style]:only-child'))
    return null
  const firstStyle = root.firstElementChild?.getAttribute('style') ?? ''
  if (/white-space:\s*pre/i.test(firstStyle) && /monospace|menlo|consolas|courier/i.test(firstStyle) && !root.querySelector('pre code'))
    return null

  let rich = false
  const block = (value: string) => value.trim() ? '\n\n' + value.trim() + '\n\n' : ''
  // Collapse only adjacent block boundaries, never whitespace within a code fence.
  function children(node: Node): string {
    let result = ''
    for (const child of Array.from(node.childNodes)) {
      const value = render(child)
      if (value.startsWith('\n\n')) result = result.trimEnd()
      result += result.endsWith('\n\n') ? value.trimStart() : value
    }
    return result
  }

  function list(el: Element): string {
    let index = Number.parseInt(el.getAttribute('start') ?? '1', 10) || 1
    return Array.from(el.children).filter(li => li.tagName === 'LI').map((li) => {
      const prefix = el.tagName === 'OL' ? `${index++}. ` : '- '
      const body = children(li).trim().replace(/\n{2,}/g, '\n')
      return prefix + body.replace(/\n/g, '\n' + ' '.repeat(prefix.length))
    }).join('\n')
  }

  function table(el: Element): string {
    const rows = tableRows(el, cell => escapeCellText(children(cell).trim().replace(/\n+/g, '\n')))
    const width = rows.reduce((max, row) => Math.max(max, row.length), 0)
    if (!width) return ''
    rows.splice(1, 0, Array<string>(width).fill('---'))
    return rows.map(row => '| ' + Array.from({ length: width }, (_, i) => row[i] ?? '').join(' | ') + ' |').join('\n')
  }

  function render(node: Node): string {
    if (node.nodeType === 3) return literal(node.textContent ?? '')
    if (node.nodeType !== 1) return ''
    const el = node as HTMLElement
    const tag = el.tagName
    if (tag === 'BR') return '\n'
    if (tag === 'A' || tag === 'IMG') {
      const image = tag === 'IMG'
      const href = destination(el.getAttribute(image ? 'src' : 'href'))
      const label = image ? literal(el.getAttribute('alt') ?? '') : children(el).trim()
      if (!href) return label
      rich = true
      return (image ? '!' : '') + '[' + (label || (image ? '' : literal(href))) + '](' + href + ')'
    }
    if (tag === 'PRE' || tag === 'CODE') {
      const value = el.textContent ?? ''
      if (!value) return ''
      rich = true
      if (tag === 'CODE') return code(value, false)
      const lang = el.querySelector('code')?.className.match(/(?:^|\s)language-([\w+-]+)/)?.[1]
      return block(code(value, true, lang))
    }
    if (tag === 'UL' || tag === 'OL' || tag === 'TABLE') {
      rich = true
      return block(tag === 'TABLE' ? table(el) : list(el))
    }
    let value = children(el)
    if (!value.trim()) return value
    if (/^H[1-6]$/.test(tag)) {
      rich = true
      return block('#'.repeat(Number(tag[1])) + ' ' + value.trim())
    }
    if (tag === 'BLOCKQUOTE') {
      rich = true
      return block(value.trim().split('\n').map(line => line ? '> ' + line : '>').join('\n'))
    }
    const style = el.style
    const bold = /^(B|STRONG)$/.test(tag) || /^(bold|[6-9]00)$/.test(style.fontWeight)
    const italic = /^(I|EM)$/.test(tag) || style.fontStyle === 'italic'
    const strike = /^(S|DEL|STRIKE)$/.test(tag) || /line-through/.test(style.textDecoration)
    if (bold || italic || strike) rich = true
    if (bold) value = wrap(value, '**')
    if (italic) value = wrap(value, '*')
    if (strike) value = wrap(value, '~~')
    return /^(P|DIV|SECTION|ARTICLE)$/.test(tag) ? block(value) : value
  }

  const result = children(root).trim()
  return rich && result ? result : null
}

/** Returning null lets CodeMirror handle the original text/plain clipboard. */
export function richPaste(state: EditorState, data: DataTransfer, plain: boolean) {
  if (plain || state.readOnly || data.types.includes('vscode-editor-data')) return null
  const html = data.getData('text/html')
  if (!html) return null
  for (const { head } of state.selection.ranges) {
    const tree = ensureSyntaxTree(state, head, 50)
    if (!tree) return null
    for (let node = tree.resolve(head, -1); node; ) {
      if (node.name === 'FencedCode' || node.name === 'CodeBlock' || node.name === 'InlineCode')
        return null
      if (!node.parent) break
      node = node.parent
    }
  }
  try {
    return htmlToMarkdown(html)
  }
  catch {
    // Extremely deep or malformed clipboard trees can exceed DOM traversal limits.
    return null
  }
}
