import { history, undo } from '@codemirror/commands'
import { StateEffect, type TransactionSpec } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { parseHTML } from 'linkedom'
import { afterEach, expect, it, vi } from 'vitest'
import { createDocumentState } from '../../src/renderer/src/editor'
import { pasteIntoTable, tableShiftClick } from '../../src/renderer/src/editor/table-editing'
import { clipboardTable } from '../../src/renderer/src/editor/table-paste'

afterEach(() => { vi.unstubAllGlobals() })

function clipboard(payload: Record<string, string>) {
  return { types: Object.keys(payload), getData: (type: string) => payload[type] ?? '' }
}

const source = '| A | B |\r\n| :-- | --: |\r\n| C | D |'

function paste(payload: Record<string, string>, select = false) {
  let state = createDocumentState(source)
  state = state.update({ selection: { anchor: state.doc.toString().indexOf('D') }, effects: StateEffect.appendConfig.of(history()) }).state
  if (select)
    state = state.update(tableShiftClick(state, { tableFrom: 0, row: 1, column: 0, pos: state.doc.line(3).from + 2 })!).state
  const view = {
    get state() { return state },
    dispatch: vi.fn((spec: TransactionSpec) => { state = state.update(spec).state }),
    focus: vi.fn(),
  } as unknown as EditorView
  const event = { clipboardData: clipboard(payload), preventDefault: vi.fn() } as unknown as ClipboardEvent
  expect(pasteIntoTable(event, view)).toBe(true)
  expect(event.preventDefault).toHaveBeenCalledOnce()
  expect(view.dispatch).toHaveBeenCalledOnce()
  return view
}

it('prefers HTML cells over text, discards active markup and grows the grid in one undo step', () => {
  vi.stubGlobal('document', parseHTML('<html><body></body></html>').document)
  const view = paste({
    'text/plain': 'ignored\ttext',
    'text/html': '<table><thead><tr><th>One</th><th>Two</th></tr></thead>'
      + '<tbody><tr><td><b>x|y</b><script>bad()</script></td><td>a<br>b &amp; c</td></tr></tbody></table>',
  })
  expect(view.state.sliceDoc()).toBe('| A | B |  |\r\n| :-- | --: | --- |\r\n| C | One | Two |\r\n|  | x\\|y | a<br>b & c |')
  expect(undo(view)).toBe(true)
  expect(view.state.sliceDoc()).toBe(source)
})

it('handles quoted CSV, escaped quotes, embedded CRLF and a final empty cell over a smaller selection', () => {
  const view = paste({ 'text/plain': '"Smith, Jane","a""b","one\r\ntwo"\r\nx|y,42,\r\n' }, true)
  expect(view.state.sliceDoc()).toBe('| A | B |  |\r\n| :-- | --: | --- |\r\n| Smith, Jane | a"b | one<br>two |\r\n| x\\|y | 42 |  |')
})

it('keeps quoted tabs, newlines and commas within TSV cells', () => {
  const view = paste({ 'text/plain': '"a\tb"\t"c\nd"\n1,000\t"e""f"\n' })
  expect(view.state.doc.line(3).text).toBe('| C | a\tb | c<br>d |')
  expect(view.state.doc.line(4).text).toBe('|  | 1,000 | e"f |')
})

it('respects explicit CSV and internal cell formats', () => {
  expect(clipboardTable(clipboard({ 'text/csv': '\uFEFFa, b', 'text/plain': 'other' }), false)).toEqual([['a', ' b']])
  expect(clipboardTable(clipboard({ 'text/plain': '"a,b"\tc', 'application/x-capydown-cells': '1' }), false)).toEqual([['"a,b"', 'c']])
})

it.each(['"literal"', 'Hello, world', 'plain text', 'a,b\nc', '"unclosed,a'])('defers ambiguous or malformed text %s', (text) => {
  expect(clipboardTable(clipboard({ 'text/plain': text }), false)).toBeNull()
})
