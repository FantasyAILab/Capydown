import JSZip from 'jszip'
import { describe, expect, it, vi } from 'vitest'
import { markdownToDocx } from '../../src/main/export/docx'
import { parseFrontMatter } from '../../src/shared/front-matter'
import { themeMap } from '../../src/renderer/src/config/theme'
import { createDocumentState } from '../../src/renderer/src/editor'
import { buildLivePreviewDecorations } from '../../src/renderer/src/editor/live-preview'
import { parsePrintMarkdown } from '../../src/renderer/src/utils/export-document'
import { initRenderer } from '../../src/renderer/src/utils/renderer'

vi.mock('mermaid', () => ({ default: {} }))
vi.mock('../../src/renderer/src/utils/index', () => ({ getStyleString: () => '' }))

const renderer = initRenderer({ theme: themeMap.default, fonts: 'serif', size: '16px', isUseIndent: false })

describe('document front matter', () => {
  it.each([['---', '\n'], ['...', '\n'], ['---', '\r\n'], ['...', '\r\n']])('strips %s with %j in all export paths', async (close, nl) => {
    const header = ['\uFEFF---  ', 'title: Private', '# Hidden', close + '\t', ''].join(nl)
    const body = [nl + '# Public', '', '---', '', 'After'].join(nl)
    const source = header + body
    expect(parseFrontMatter(source)).toMatchObject({ length: header.length, body })
    const parsed = renderer.parseFrontMatterAndContent(source)
    expect(parsed.yamlData.title).toBe('Private')
    expect(parsed.markdownContent).toBe(body)
    const zip = await JSZip.loadAsync(await markdownToDocx(source))
    const xml = await zip.file('word/document.xml')!.async('string')
    for (const result of [renderer.parse(source), renderer.parseBody(parsed.markdownContent), parsePrintMarkdown(source).raw, xml]) {
      expect(result).not.toMatch(/Private|Hidden/)
      expect(result).toContain('Public')
      expect(result).toContain('After')
    }
  })

  it('keeps body rules and unclosed or malformed delimiters intact', () => {
    for (const source of ['Intro\n---\ntitle: body\n---', '\n---\na\n...', '---\na: 1\n----', '---\ntitle: body\n... more']) {
      expect(parseFrontMatter(source)).toEqual({ length: 0, yaml: '', body: source })
    }
    expect(parseFrontMatter('---\n...').body).toBe('')
    const parsed = renderer.parseFrontMatterAndContent('---\nbad: [\n...\n---\nKeep\n---')
    expect(parsed.yamlData).toEqual({})
    expect(renderer.parseBody(parsed.markdownContent)).toContain('Keep')
  })

  it('decorates the entire header beyond 20k and resumes preview on the next line', () => {
    const state = createDocumentState(`---\nkey: ${'a'.repeat(21000)}\n...\n[TOC]\n# Public`)
    const lines: number[] = []
    let toc = false
    buildLivePreviewDecorations(state).between(0, state.doc.length, (from, _to, deco) => {
      if (deco.spec.class === 'cm-lp-frontmatter') lines.push(state.doc.lineAt(from).number)
      if (deco.spec.widget?.entries) toc = true
    })
    expect(lines).toEqual([1, 2, 3])
    expect(toc).toBe(true)
  })
})
