import JSZip from 'jszip'
import { describe, expect, it, vi } from 'vitest'
import { markdownToDocx } from '../../src/main/export/docx'
import { themeMap } from '../../src/renderer/src/config/theme'
import { createDocumentState } from '../../src/renderer/src/editor'
import { buildLivePreviewDecorations } from '../../src/renderer/src/editor/live-preview'
import { parsePrintMarkdown } from '../../src/renderer/src/utils/export-document'
import { initRenderer } from '../../src/renderer/src/utils/renderer'

vi.mock('mermaid', () => ({ default: {} }))
vi.mock('../../src/renderer/src/utils/index', () => ({ getStyleString: () => '' }))

const md = 'Intro\n [ToC]  \n# **Start**\n\n~~~\n[TOC]\n# Hidden\n~~~\n\n### Next\n\nStart\n===\n\ninline [toc]'
function widgets(state: ReturnType<typeof createDocumentState>) {
  const found: { entries: { text: string, line: number, depth: number }[] }[] = []
  buildLivePreviewDecorations(state).between(0, state.doc.length, (_from, _to, deco) => {
    if (deco.spec.widget?.entries) found.push(deco.spec.widget)
  })
  return found
}

describe('in-document contents', () => {
  it('updates heading targets, skips fences and reveals the marker while editing', () => {
    const state = createDocumentState(md)
    expect(widgets(state)).toHaveLength(1)
    expect(widgets(state)[0].entries.map(e => [e.text, e.line, e.depth])).toEqual([
      ['Start', 2, 0], ['Next', 9, 1], ['Start', 11, 0],
    ])
    expect(widgets(state.update({ selection: { anchor: 8 } }).state)).toEqual([])
    const edited = state.update({ changes: { from: md.length, insert: '\n# Added' } }).state
    expect(widgets(edited)[0].entries.at(-1)?.text).toBe('Added')
  })

  it('links duplicate and setext headings in preview, HTML and PDF without stale entries', () => {
    const renderer = initRenderer({ theme: themeMap.default, fonts: 'serif', size: '16px', isUseIndent: false })
    for (const render of [renderer.parse, (source: string) => parsePrintMarkdown(source).raw]) {
      const html = render(md)
      expect(html.match(/<nav /g)).toHaveLength(1)
      for (const id of ['start', 'next', 'start-1']) {
        expect(html).toContain(`href="#${id}"`)
        expect(html).toContain(`id="${id}"`)
      }
      expect(html).toContain('margin-left:1.5em')
      expect(html).toContain('[TOC]')
      expect(html).toContain('inline [toc]')
      expect(html).not.toContain('#hidden')
      expect(render('[toc]')).not.toContain('href=')
      expect(render('    [toc]\n\n```\n[toc]\n```')).not.toContain('<nav')
    }
  })

  it('writes indented internal links and matching Word bookmarks', async () => {
    const zip = await JSZip.loadAsync(await markdownToDocx(md))
    const xml = await zip.file('word/document.xml')!.async('string')
    expect(xml).not.toContain('[ToC]')
    expect(xml).toContain('w:left="420"')
    for (const id of ['start', 'next', 'Heading_3']) {
      expect(xml).toContain(`w:anchor="${id}"`)
      expect(xml).toContain(`w:name="${id}"`)
    }
  })
})
