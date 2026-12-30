import { EditorState, StateEffect, type TransactionSpec } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { parseHTML } from 'linkedom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDocumentState } from '../../src/renderer/src/editor'
import { codeBlockBody, CodeLangWidget, codeOptions, setCodeLanguage, toggleCodeOption } from '../../src/renderer/src/editor/code-block'
import { buildLivePreviewDecorations } from '../../src/renderer/src/editor/live-preview'

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('fenced code controls', () => {
  it.each([
    ['~~~js\r\n  const x = 1\r\n\r\n  x  \r\n~~~', '  const x = 1\r\n\r\n  x  '],
    ['````md\n```\nhello\n```\n````', '```\nhello\n```'],
    ['~~~\n~~~', ''], ['~~~\n\n~~~', ''], ['~~~\nfirst\n\n~~~', 'first\n'],
    ['~~~python\nprint(1)\n', 'print(1)\n'], ['~~~', ''],
  ])('copies only the body of %j', (source, body) => {
    expect(codeBlockBody(createDocumentState(source), 0)).toBe(body)
  })

  it('omits container prefixes without removing indentation or introducing line numbers', () => {
    const state = createDocumentState('> ~~~js\n>   x\n> y\n> ~~~')
    expect(codeBlockBody(state, 2)).toBe('  x\ny')
    expect(codeBlockBody(state, 0)).toBeNull()
  })

  it.each([
    ['```', 'python', '```python'],
    ['````  js  title="demo" ', 'typescript', '````  typescript  title="demo" '],
    ['~~~~bash', 'go', '~~~~go'],
    ['```json', '', '```'],
  ])('sets the language on %s without rewriting the body or fence', (opening, lang, expected) => {
    const tail = '\n  test\n' + opening.match(/^[~`]+/)![0]
    const state = createDocumentState(opening + tail)
    const updated = state.update(setCodeLanguage(state, 0, lang)!).state
    expect(updated.sliceDoc()).toBe(expected + tail)
    expect(setCodeLanguage(updated, 0, lang)).toBeNull()
  })

  it('rejects stale positions, invalid language tokens and read-only edits', () => {
    const state = createDocumentState('~~~js\ncode\n~~~')
    expect(setCodeLanguage(state, 1, 'css')).toBeNull()
    expect(setCodeLanguage(state, 0, 'js\n~~~')).toBeNull()
    const locked = state.update({ effects: StateEffect.appendConfig.of(EditorState.readOnly.of(true)) }).state
    expect(setCodeLanguage(locked, 0, 'css')).toBeNull()
  })

  it('numbers only body lines and scrolls one block independently across edits', () => {
    const source = '~~~js\none\n\nthree\n~~~\n\n~~~\nfour\n~~~'
    let state = createDocumentState(source)
    const toggle = (option: 'wrap' | 'numbers') => toggleCodeOption.of({ from: 0, option })
    expect(codeOptions(state, 0)).toEqual({ wrap: true, numbers: false })
    state = state.update({ effects: [toggle('numbers'), toggle('wrap')] }).state
    expect(state.sliceDoc()).toBe(source)
    expect(codeOptions(state, source.indexOf('~~~\nfour'))).toEqual({ wrap: true, numbers: false })
    const numbers: string[] = []
    for (const set of state.facet(EditorView.decorations)) {
      if (typeof set === 'function') continue
      set.between(0, state.doc.length, (from, _to, deco) => {
        const number = deco.spec.attributes?.['data-code-line']
        if (number) numbers.push(`${state.doc.lineAt(from).number}:${number}`)
      })
    }
    expect(numbers).toEqual(['2:1', '3:2', '4:3'])
    const wrappers: number[][] = []
    for (const set of state.facet(EditorView.blockWrappers)) {
      if (typeof set === 'function') continue
      set.between(0, state.doc.length, (from, to) => { wrappers.push([from, to]) })
    }
    expect(wrappers).toEqual([[source.indexOf('one'), source.indexOf('~~~', 1)]])
    const moved = state.update({ changes: { from: 0, insert: 'intro\n\n' } }).state
    expect(codeOptions(moved, 7)).toEqual({ wrap: false, numbers: true })
    const replaced = moved.update({ changes: { from: 7, to: moved.doc.length, insert: '~~~\nnew\n~~~' } }).state
    expect(codeOptions(replaced, 7)).toEqual({ wrap: true, numbers: false })
  })

  it('offers common languages and gives temporary feedback when copying the current code', async () => {
    vi.useFakeTimers()
    const { document } = parseHTML('<html><body></body></html>')
    const clipboardWriteText = vi.fn(async () => true)
    vi.stubGlobal('document', document)
    vi.stubGlobal('window', { $api: { clipboardWriteText } })
    let state = createDocumentState('~~~\nhello\n~~~')
    const view = {
      get state() { return state },
      dispatch(spec: TransactionSpec) { state = state.update(spec).state },
      focus: vi.fn(),
    } as unknown as EditorView
    buildLivePreviewDecorations(state).between(0, state.doc.length, (_from, _to, deco) => {
      const widget = deco.spec.widget
      if (widget instanceof CodeLangWidget) document.body.append(widget.toDOM(view))
    })
    expect(document.querySelector('option[value="typescript"]')).toBeTruthy()
    expect(document.querySelector('option[value="mermaid"]')).toBeTruthy()
    const copy = document.querySelector<HTMLButtonElement>('button[aria-live]')!
    state = state.update({ changes: { from: 4, insert: '  ' } }).state
    copy.click()
    await vi.advanceTimersByTimeAsync(1)
    expect(clipboardWriteText).toHaveBeenCalledWith('  hello')
    expect(copy.textContent).toBe('已复制')
    await vi.advanceTimersByTimeAsync(1500)
    expect(copy.textContent).toBe('复制')
  })
})
