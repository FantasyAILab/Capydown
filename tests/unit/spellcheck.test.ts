import { parseHTML } from 'linkedom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createDocumentState, MarkdownEditor } from '../../src/renderer/src/editor'
import { spellcheckMarks } from '../../src/renderer/src/editor/spellcheck'
import { workbenchSettings } from './workbench-settings'

afterEach(() => { vi.unstubAllGlobals() })

describe('system spellcheck', () => {
  it('defaults off, updates menu state and restores the persisted choice', async () => {
    const { wb, restart } = workbenchSettings()
    expect(wb.spellcheck).toBe(false)
    wb.spellcheck = true
    expect(wb.menuState.spellcheck).toBe(true)
    await nextTick()
    expect(restart().spellcheck).toBe(true)
  })

  it('excludes Markdown syntax while keeping surrounding prose checkable', () => {
    const text = [
      '---', 'title: Hidden', '---', 'Words `varname` [link](target) $math$ **visible**',
      '', '~~~js', 'function demo()', '~~~', '', '$$', 'x + y', '$$', '',
      'https://domain.com/test <a@example.org> http://localhost:3000/foo', '',
      '<div title="a > b">prose <code>identifier</code></div>', '', '    indented',
    ].join('\n')
    const state = createDocumentState(text)
    const covered = new Set<number>()
    spellcheckMarks(state).between(0, text.length, (from, to, mark) => {
      expect(mark.spec.attributes.spellcheck).toBe('false')
      for (let i = from; i < to; i++) covered.add(i)
    })
    for (const token of ['Hidden', 'varname', 'link', 'target', 'math', 'function demo', 'x + y', 'domain', 'example', 'localhost', 'title="a > b"', 'identifier', 'indented']) {
      const start = text.indexOf(token)
      for (let i = 0; i < token.length; i++) expect(covered.has(start + i), token).toBe(true)
    }
    for (const token of ['Words', 'visible', 'prose']) expect(covered.has(text.indexOf(token))).toBe(false)
  })

  it('toggles the live surface and exclusions across source mode and cached documents', () => {
    const { window, document } = parseHTML('<html><head></head><body></body></html>')
    vi.stubGlobal('window', window)
    vi.stubGlobal('document', document)
    vi.stubGlobal('MutationObserver', window.MutationObserver)
    vi.stubGlobal('requestAnimationFrame', () => 1)
    vi.stubGlobal('cancelAnimationFrame', () => {})
    document.getSelection = () => null
    document.hasFocus = () => false
    const editor = new MarkdownEditor({ parent: document.body, preview: { resolveImage: src => src } })
    try {
      const surface = editor.view.contentDOM
      editor.loadDocument('Hello `word`')
      expect(surface.getAttribute('spellcheck')).toBe('false')
      editor.sessions.save('/a.md', 'v1')
      editor.loadDocument('Other')
      editor.setSpellcheck(true)
      editor.restoreDocument('/a.md', 'v1')
      expect(surface.getAttribute('spellcheck')).toBe('true')
      editor.setSourceMode(true)
      expect(surface.querySelector('[spellcheck=false]')?.textContent).toContain('word')
      editor.setValue('Only prose')
      expect(surface.querySelector('[spellcheck=false]')).toBeNull()
      editor.setSpellcheck(false)
      expect(surface.getAttribute('spellcheck')).toBe('false')
    }
    finally {
      editor.destroy()
    }
  })
})
