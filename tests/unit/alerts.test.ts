import JSZip from 'jszip'
import { describe, expect, it, vi } from 'vitest'
import { markdownToDocx } from '../../src/main/export/docx'
import { alertMarker } from '../../src/shared/alerts'
import { themeMap } from '../../src/renderer/src/config/theme'
import { createDocumentState } from '../../src/renderer/src/editor'
import { buildLivePreviewDecorations } from '../../src/renderer/src/editor/live-preview'
import { parsePrintMarkdown } from '../../src/renderer/src/utils/export-document'
import { initRenderer } from '../../src/renderer/src/utils/renderer'

vi.mock('mermaid', () => ({ default: {} }))
vi.mock('../../src/renderer/src/utils/index', () => ({ getStyleString: () => '' }))

function preview(md: string, anchor: number) {
  const state = createDocumentState(md).update({ selection: { anchor } }).state
  const titles: string[] = []
  let lines = 0
  buildLivePreviewDecorations(state).between(0, state.doc.length, (_from, _to, deco) => {
    if (deco.spec.widget?.variant) titles.push(deco.spec.widget.variant.title)
    if (deco.spec.class?.includes('cm-lp-alert')) lines++
  })
  return { titles, lines }
}

describe('GitHub alerts', () => {
  it.each(['Note', 'Tip', 'Important', 'Warning', 'Caution'])('styles %s across editor and exports', async (title) => {
    const marker = `> [!${title}]  `
    const md = marker + '\n> **Body**\n>\n> Detail'
    const variant = alertMarker(marker)!.variant
    expect(alertMarker(marker.toUpperCase())?.variant).toEqual(variant)
    expect(preview(md, md.length)).toEqual({ titles: [title], lines: 4 })
    expect(preview(md, 5).titles).toEqual([])
    const renderer = initRenderer({ theme: themeMap.default, fonts: 'serif', size: '16px', isUseIndent: false })
    for (const html of [renderer.parse(md), parsePrintMarkdown(md).raw]) {
      expect(html).toContain(`markdown-alert-${title.toLowerCase()}`)
      expect(html).toContain(variant.color)
      expect(html).toContain(`</svg>${title}`)
      expect(html).toMatch(/<strong[^>]*>Body/)
      expect(html).toContain('Detail')
      expect(html).not.toContain('[!')
    }
    const zip = await JSZip.loadAsync(await markdownToDocx(md))
    const xml = await zip.file('word/document.xml')!.async('string')
    expect(xml).toContain(`${variant.icon} ${title}`)
    expect(xml).toContain(`w:color="${variant.color.slice(1)}"`)
    expect(xml).toContain('Body')
    expect(xml).toContain('Detail')
    expect(xml).not.toContain('[!')
  })

  it('leaves code, unknown markers, and ordinary quotes alone', () => {
    const md = '~~~\n> [!WARNING]\n~~~\n\n> [!INVALID]\n\n> [!note] inline\n\n> ordinary'
    expect(preview(md, 0).titles).toEqual([])
    expect(parsePrintMarkdown(md).raw).not.toContain('markdown-alert')
    expect(parsePrintMarkdown('> [!TIP]\n> - first\n> - second').raw).toContain('<li>second</li>')
  })
})
