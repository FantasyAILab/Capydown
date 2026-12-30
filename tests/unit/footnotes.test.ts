import JSZip from 'jszip'
import { Marked } from 'marked'
import { describe, expect, it, vi } from 'vitest'
import { markdownToDocx } from '../../src/main/export/docx'
import { markedFootnotes } from '../../src/shared/marked-footnotes'
import { themeMap } from '../../src/renderer/src/config/theme'
import { insertSnippet, linkContextAt } from '../../src/renderer/src/editor/affordances'
import { footnoteAt } from '../../src/renderer/src/editor/footnotes'
import { createDocumentState } from '../../src/renderer/src/editor'
import { buildLivePreviewDecorations } from '../../src/renderer/src/editor/live-preview'
import { parsePrintMarkdown } from '../../src/renderer/src/utils/export-document'
import { initRenderer } from '../../src/renderer/src/utils/renderer'

vi.mock('mermaid', () => ({ default: {} }))
vi.mock('../../src/renderer/src/utils/index', () => ({ getStyleString: () => '' }))

const source = [
  'Start[^note][^1] and again[^NOTE].',
  '',
  '[^1]: Single',
  '[^note]: First **line**',
  '    continuation',
  '',
  '    second paragraph',
  '',
  'End.',
].join('\n')

describe('author footnotes', () => {
  it('resolves adjacent and repeated notes in reading order and jumps back to the first reference', () => {
    const state = createDocumentState(source)
    const ref = source.indexOf('[^note]')
    const def = source.indexOf('[^note]:')
    expect(footnoteAt(state, ref)).toEqual({ number: 1, target: def, text: 'First **line**\ncontinuation\n\nsecond paragraph' })
    expect(footnoteAt(state, source.indexOf('[^1]'))?.number).toBe(2)
    expect(footnoteAt(state, source.indexOf('[^NOTE]'))?.target).toBe(def)
    expect(footnoteAt(state, def)?.target).toBe(ref)
    expect(linkContextAt(state, source.indexOf('[^1]') + 2)).toBeNull()
    const badges: number[] = []
    buildLivePreviewDecorations(state).between(0, source.length, (from, _to, deco) => {
      if (deco.spec.widget) {
        badges.push(from)
        expect(deco.spec.widget.target).toBe(footnoteAt(state, from)?.target)
        expect(deco.spec.widget.title).toBe(footnoteAt(state, from)?.text)
      }
    })
    expect(badges).toHaveLength(5)
    const edited = state.update({ changes: { from: def, to: source.length } }).state
    expect(footnoteAt(edited, ref)).toBeUndefined()
  })

  it('dispatches a scroll and selection for clicks in both directions', () => {
    const state = createDocumentState('Text[^a]\n\n[^a]: note')
    const view = { dispatch: vi.fn(), focus: vi.fn() }
    vi.stubGlobal('document', { createElement: () => Object.assign(new EventTarget(), { setAttribute: vi.fn() }) })
    try {
      buildLivePreviewDecorations(state).between(0, state.doc.length, (from, _to, deco) => {
        const widget = deco.spec.widget
        if (!widget)
          return
        const button = widget.toDOM(view)
        button.dispatchEvent(Object.assign(new Event('click'), { metaKey: from === 4 }))
        expect(view.dispatch).toHaveBeenLastCalledWith(expect.objectContaining({
          selection: { anchor: from === 4 ? 10 : 4 }, scrollIntoView: true,
        }))
      })
      expect(view.focus).toHaveBeenCalledTimes(2)
    }
    finally {
      vi.unstubAllGlobals()
    }
  })

  it('inserts a fresh reference and definition together and positions the caret for typing', () => {
    const state = createDocumentState('A[^1]\n\n[^1]: first').update({ selection: { anchor: 1 } }).state
    const result = state.update(insertSnippet(state, 'footnote')).state
    expect(result.sliceDoc()).toBe('A[^2][^1]\n\n[^1]: first\n\n[^2]: ')
    expect(result.selection.main.head).toBe(result.doc.length)
    expect(footnoteAt(result, 1)?.target).toBe(result.doc.length - 6)
  })

  it('leaves escaped, missing and code references literal and ignores fenced definitions', () => {
    const md = '\\[^x] `[^x]` [^missing]\n\n```\n[^missing]: code\n```\n\n[^x]: unused'
    const state = createDocumentState(md)
    expect(footnoteAt(state, 1)).toBeUndefined()
    expect(footnoteAt(state, md.indexOf('[^missing]'))).toBeUndefined()
    const html = new Marked(markedFootnotes).parse(md, { async: false })
    expect(html).toContain('<code>[^x]</code>')
    expect(html).toContain('[^missing]')
    expect(html).not.toContain('class="footnotes"')
  })

  it('renders a numbered section with rich text and distinct backlinks in the print parser', () => {
    const { raw: html } = parsePrintMarkdown(source)
    expect(html).toContain('<a href="#fn_1">1</a>')
    expect(html).toContain('<a href="#fn_2">2</a>')
    expect(html).toContain('id="fnref_1_2"')
    expect(html).toContain('href="#fnref_1_1"')
    expect(html).toContain('href="#fnref_1_2"')
    expect(html.indexOf('class="footnotes"')).toBeGreaterThan(html.indexOf('End.'))
    expect(html).toMatch(/<li id="fn_1">First <strong>line<\/strong>[\s\S]*continuation[\s\S]*second paragraph/)
    expect(html).toContain('<li id="fn_2">Single')
    expect(parsePrintMarkdown('Missing[^1]').raw).toContain('Missing[^1]')
  })

  it('distinguishes a colon after an inline reference from a definition on the next line', () => {
    const md = 'A[^a]: text\n[^a]: note\n\tmore'
    const { raw } = parsePrintMarkdown(md)
    expect(raw).toContain('</sup>: text')
    expect(raw).toMatch(/id="fn_1">note<br[^>]*>\s*more/)
    expect(footnoteAt(createDocumentState(md), 1)?.text).toBe('note\nmore')
  })

  it('keeps WeChat citations independent from author notes in the preview used for HTML export', () => {
    const renderer = initRenderer({ theme: themeMap.default, fonts: 'serif', size: '16px', isUseIndent: false })
    const md = '[site](https://example.org) and note[^a].\n\n[^a]: explanation'
    for (const citeStatus of [true, false]) {
      renderer.reset({ citeStatus })
      const html = renderer.parse(md)
      expect(html).toContain('href="#fn_1"')
      expect(html).toContain('id="fn_1">explanation')
      expect(html.includes('<sup>[1]</sup>')).toBe(citeStatus)
      const citations = renderer.buildFootnotes()
      expect(citations.includes('引用链接')).toBe(citeStatus)
      expect(citations.includes('https://example.org')).toBe(citeStatus)
      expect(citations).not.toContain('explanation')
    }
  })

  it('writes superscripts, bookmarks and navigable return links to Word', async () => {
    const zip = await JSZip.loadAsync(await markdownToDocx(source))
    const xml = await zip.file('word/document.xml')!.async('string')
    expect(xml).toContain('w:val="superscript"')
    for (const name of ['fn_1', 'fn_2', 'fnref_1_1', 'fnref_1_2', 'fnref_2_1']) {
      expect(xml).toContain(`w:name="${name}"`)
      expect(xml).toContain(`w:anchor="${name}"`)
    }
    expect(xml.indexOf('continuation')).toBeGreaterThan(xml.indexOf('End.'))
    expect(xml).toContain('second paragraph')
    expect(xml).not.toContain('[^note]')
  })
})
