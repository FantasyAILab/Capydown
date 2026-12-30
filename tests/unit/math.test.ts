import type { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import JSZip from 'jszip'
import { parseHTML } from 'linkedom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markdownToDocx } from '../../src/main/export/docx'
import { themeMap } from '../../src/renderer/src/config/theme'
import { createDocumentState } from '../../src/renderer/src/editor'
import { buildPrintHtml, parsePrintMarkdown } from '../../src/renderer/src/utils/export-document'
import { standaloneHtml } from '../../src/renderer/src/utils/export-html'
import { initRenderer } from '../../src/renderer/src/utils/renderer'

vi.mock('mermaid', () => ({ default: {} }))
vi.mock('dompurify', () => ({ default: { sanitize: (html: string) => html } }))
vi.mock('../../src/renderer/src/utils/index', () => ({ getStyleString: () => '' }))
afterEach(() => { vi.unstubAllGlobals() })

const renderer = initRenderer({ theme: themeMap.default, fonts: 'serif', size: '16px', isUseIndent: false })
const source = '前$x_1^2$后\n$$\\sqrt{y}$$\n$$\n\\frac{1}{2} + \\alpha\n$$\nend'
const literal = 'Cost $5 and $10, $5–$10. \\$x$ `$code$`\n\n~~~\n$$hidden$$\n$z$\n~~~\n\n    $indented$'

function widgets(state: EditorState) {
  const found: HTMLElement[] = []
  vi.stubGlobal('document', parseHTML('<html><body></body></html>').document)
  for (const set of state.facet(EditorView.decorations)) {
    if (typeof set === 'function') continue
    set.between(0, state.doc.length, (_, __, deco) => {
      const widget = deco.spec.widget
      if (widget?.tex) found.push(widget.toDOM({ state }))
    })
  }
  return found
}

describe('local math rendering', () => {
  it('keeps currency, escaped dollars and code literal and resumes at a valid formula', () => {
    const input = literal + '\n\n$5 and $10 plus $2+2=4$'
    expect(widgets(createDocumentState(input))).toHaveLength(1)
    for (const html of [renderer.parse(input), parsePrintMarkdown(input).raw]) {
      expect(html).toContain('$5 and $10')
      expect(html).toContain('$$hidden$$')
      expect(html).toContain('$code$')
      expect(html.match(/class="katex"/g)).toHaveLength(1)
      expect(html).toContain('2+2=4')
    }
  })

  it('reveals only touched expressions across cursor and selection changes', () => {
    const state = createDocumentState(source)
    const elements = widgets(state)
    expect(elements.map(el => el.tagName)).toEqual(['SPAN', 'DIV', 'DIV'])
    expect(elements[0].querySelector('msubsup')).toBeTruthy()
    expect(elements[1].querySelector('.katex-display msqrt')).toBeTruthy()
    expect(elements[2].querySelector('mfrac')).toBeTruthy()
    const editing = state.update({ selection: { anchor: source.indexOf('_') } }).state
    expect(widgets(editing).map(el => el.tagName)).toEqual(['DIV', 'DIV'])
    const selected = editing.update({ selection: { anchor: source.indexOf('后') + 1, head: source.indexOf('frac') } }).state
    expect(widgets(selected).map(el => el.tagName)).toEqual(['SPAN'])
    expect(widgets(selected.update({ selection: { anchor: source.length } }).state)).toHaveLength(3)
    expect(selected.sliceDoc()).toBe(source)
  })

  it('shows invalid TeX as escaped text and continues rendering', () => {
    const input = 'bad $\\badcmd{<img>}$ then $x$'
    const elements = widgets(createDocumentState(input))
    expect(elements[0].querySelector('.katex-error')?.textContent).toContain('<img>')
    expect(elements[0].querySelector('img')).toBeNull()
    expect(elements[1].querySelector('math')).toBeTruthy()
    for (const html of [renderer.parse(input), parsePrintMarkdown(input).raw]) {
      expect(html).toContain('katex-error')
      expect(html).toContain('&lt;img&gt;')
      expect(html).toContain('katex-html')
    }
  })

  it('embeds HTML, MathML and offline WOFF2 fonts in HTML and print documents', async () => {
    vi.stubGlobal('DOMParser', class {
      parseFromString(body: string) { return parseHTML(`<html>${body}</html>`).document }
    })
    const print = await buildPrintHtml({ markdown: source, title: '', baseDir: '', theme: 'github' })
    for (const html of [standaloneHtml(renderer.parse(source)), print]) {
      expect(html.match(/class="katex-html"/g)).toHaveLength(3)
      expect(html.match(/class="katex-display"/g)).toHaveLength(2)
      expect(html).toContain('<mfrac>')
      expect(html).toContain('url(data:font/woff2;base64,')
      expect(html).not.toMatch(/url\((?!data:)|<script/)
    }
    expect(standaloneHtml(renderer.parse(literal))).not.toContain('@font-face')
  })

  it('writes native inline and centered Word math, preserving code and invalid input', async () => {
    const zip = await JSZip.loadAsync(await markdownToDocx(source + '\n\n`$code$` and $\\badcmd$'))
    const xml = await zip.file('word/document.xml')!.async('string')
    expect(xml.match(/<m:oMath>/g)).toHaveLength(3)
    expect(xml).toContain('<m:sSubSup>')
    expect(xml).toContain('<m:rad>')
    expect(xml).toContain('<m:f>')
    expect(xml).toContain('α')
    expect(xml.match(/<w:jc w:val="center"/g)).toHaveLength(2)
    expect(xml).toContain('$code$')
    expect(xml).toContain('\\badcmd')
    expect(xml).not.toMatch(/\$\$|\\frac|\$x/)
  })
})
