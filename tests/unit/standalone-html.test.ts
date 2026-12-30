import { resolve } from 'path'
import { parseHTML } from 'linkedom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultExportPath } from '../../src/main/export/names'
import { buildStandaloneHtml } from '../../src/renderer/src/utils/export-document'

vi.mock('mermaid', () => ({ default: {} }))
vi.mock('dompurify', () => ({ default: { sanitize: (html: string) => html } }))
vi.mock('../../src/renderer/src/utils/index', () => ({ getStyleString: () => '' }))
afterEach(() => { vi.unstubAllGlobals() })

describe('standalone HTML export', () => {
  it('links directly to external sites, unique headings and footnotes in a responsive document', async () => {
    vi.stubGlobal('DOMParser', class {
      parseFromString(body: string) { return parseHTML(`<html>${body}</html>`).document }
    })
    const html = await buildStandaloneHtml({
      markdown: '[TOC]\n\n# Intro\n\n[site](https://example.com/a) [next](#intro-1) note[^a]\n\n## Intro\n\n[^a]: details',
      title: 'A & <B>', theme: 'github', baseDir: '',
    })
    const { document } = parseHTML(html)
    expect(document.title).toBe('A & <B>')
    expect(document.querySelector('a[href="https://example.com/a"]')?.textContent).toBe('site')
    expect(document.querySelectorAll('.toc a')).toHaveLength(2)
    expect(document.querySelectorAll('a[href="#intro-1"]')).toHaveLength(2)
    expect(document.querySelectorAll('.footnotes li')).toHaveLength(1)
    const links = document.querySelectorAll('a[href^="#"]')
    expect(links).toHaveLength(5)
    links.forEach(a => expect(document.getElementById(a.getAttribute('href')!.slice(1))).toBeTruthy())
    expect(html).toContain('width=device-width')
    expect(html).toContain('max-width: 52rem')
    expect(html).toContain('color-scheme: light')
    expect(html).not.toMatch(/750px|@page/)
  })

  it('uses the file stem or a safe untitled document name', () => {
    expect(defaultExportPath(resolve('my-article.md'), 'html', '.', 'ignored')).toBe(resolve('my-article.html'))
    expect(defaultExportPath(undefined, 'html', '.', 'A/B?')).toBe('A B.html')
    expect(defaultExportPath(undefined, 'html', '.')).toBe('未命名.html')
  })
})
