import { parseHTML } from 'linkedom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDocumentState } from '../../src/renderer/src/editor'
import { htmlToMarkdown, richPaste } from '../../src/renderer/src/editor/html-paste'

beforeEach(() => {
  vi.stubGlobal('document', parseHTML('<html><body></body></html>').document)
})
afterEach(() => { vi.unstubAllGlobals() })

describe('HTML clipboard conversion', () => {
  it('converts headings, inline styles, links and images', () => {
    const html = '<h2>Heading</h2><p><b>bold</b> <em>italic</em> <del>old</del> <code>a`b</code></p>'
      + '<p><a href="https://example.org/a b">site</a> <img src="file (1).png" alt="diagram"></p>'
    expect(htmlToMarkdown(html)).toBe('## Heading\n\n**bold** *italic* ~~old~~ ``a`b``\n\n[site](https://example.org/a%20b) ![diagram](file%20%281%29.png)')
    expect(htmlToMarkdown('<span style="font-weight:700;font-style:italic">both</span>')).toBe('***both***')
  })

  it('preserves list hierarchy, numbering and quotes', () => {
    const html = '<ol start="3"><li>One<ul><li>Nested</li><li>More</li></ul></li><li>Two</li></ol>'
      + '<blockquote><p>A <strong>quote</strong></p><p>More</p></blockquote>'
    expect(htmlToMarkdown(html)).toBe('3. One\n   - Nested\n   - More\n4. Two\n\n> A **quote**\n>\n> More')
  })

  it('keeps literal code with safe fences and language', () => {
    expect(htmlToMarkdown('<pre><code class="language-ts">  a &lt; b\n\n\n```\n</code></pre>'))
      .toBe('````ts\n  a < b\n\n\n```\n````')
  })

  it('makes rectangular tables with escaped pipes and cell breaks', () => {
    const html = '<table><tr><th>Name</th><th>Info</th></tr><tr><td>A|B</td><td><b>Foo</b><br>Bar</td></tr><tr><td>C</td></tr></table>'
    expect(htmlToMarkdown(html)).toBe('| Name | Info |\n| --- | --- |\n| A\\|B | **Foo**<br>Bar |\n| C |  |')
  })

  it('discards active content, unsafe URLs, event attributes and literal markup', () => {
    const html = '<script>alert(1)</script><style>b{}</style><b onclick="bad()">ok</b>'
      + '<a href="javascript:alert(1)">safe</a><img src="data:text/html,evil"><span>&lt;script&gt;</span>'
    expect(htmlToMarkdown(html)).toBe('**ok**safe&lt;script&gt;')
  })

  it.each(['', '<div><span>plain</span></div>', '<pre style="font-family:monospace;white-space:pre"><b>code</b></pre>', '<div class="xterm"><b>terminal</b></div>'])('defers trivial or editor HTML %s to text/plain', (html) => {
    expect(htmlToMarkdown(html)).toBeNull()
  })

  it('defers plain paste, source mode, VS Code and fenced code to CodeMirror', () => {
    const data = { types: ['text/html'], getData: () => '<b>bold</b>' } as unknown as DataTransfer
    const normal = createDocumentState('hello')
    expect(richPaste(normal, data, false)).toBe('**bold**')
    expect(richPaste(normal, data, true)).toBeNull()
    for (const fence of ['```', '~~~']) {
      const inside = createDocumentState(fence + 'js\nfoo\n' + fence).update({ selection: { anchor: 7 } }).state
      expect(richPaste(inside, data, false)).toBeNull()
    }
    expect(richPaste(normal, { ...data, types: ['vscode-editor-data'] }, false)).toBeNull()
  })
})
