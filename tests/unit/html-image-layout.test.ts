import { parseHTML } from 'linkedom'
import { expect, it, vi } from 'vitest'
import { MarkdownEditor } from '../../src/renderer/src/editor'

vi.mock('dompurify', () => ({ default: { sanitize: (fragment: DocumentFragment) => fragment } }))

it('keeps leading, trailing and linked images in their rendered HTML cells', () => {
  const { window, document } = parseHTML('<html><head></head><body></body></html>')
  vi.stubGlobal('window', window)
  vi.stubGlobal('document', document)
  vi.stubGlobal('HTMLElement', window.HTMLElement)
  vi.stubGlobal('MutationObserver', window.MutationObserver)
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  document.getSelection = () => null
  document.hasFocus = () => false
  const editor = new MarkdownEditor({ parent: document.body, preview: { resolveImage: src => src } })
  try {
    const html = [
      '<table>',
      '<tr><td><img src="a.png" /><br/><sub>第一张</sub></td><td>第二张<img src="b.png" /></td></tr>',
      '<tr><td><a href="docs"><img src="c.png" /></a></td><td><img src="d.png" /></td></tr>',
      '</table>',
    ].join('\n')
    editor.loadDocument(html)
    const cells = Array.from(editor.view.contentDOM.querySelectorAll('.cm-lp-html-cell'))
    expect(cells).toHaveLength(4)
    expect(cells.map(cell => cell.querySelector('.cm-image-controls img')?.getAttribute('src')))
      .toEqual(['a.png', 'b.png', 'c.png', 'd.png'])
    expect(cells[2].querySelector('[data-href] img')).toBeTruthy()
    expect(editor.getValue()).toBe(html)
  }
  finally {
    editor.destroy()
    vi.unstubAllGlobals()
  }
})
