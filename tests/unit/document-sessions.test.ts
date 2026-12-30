import { history, redo, undo, undoDepth } from '@codemirror/commands'
import { EditorState, type Transaction } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { expect, it, vi } from 'vitest'
import { DocumentSessions } from '../../src/renderer/src/editor/document-sessions'

const create = (doc: string) => EditorState.create({ doc, extensions: [history()] })

function setup(limit = 12) {
  const view = {
    state: create('A'),
    scrollDOM: { scrollTop: 220, scrollLeft: 14 },
    setState(state: EditorState) { this.state = state },
    scrollSnapshot: vi.fn(),
    dispatch: vi.fn(),
  }
  const sessions = new DocumentSessions(view as unknown as EditorView, limit)
  return { sessions, view }
}

it('restores selection, both scroll axes and real CodeMirror undo/redo across A → B → A', () => {
  const { sessions, view } = setup()
  view.state = view.state.update({ changes: { from: 1, insert: 'BC' }, selection: { anchor: 3, head: 1 } }).state
  sessions.save('A.md', 'abc')
  view.setState(create('B'))
  view.scrollDOM = { scrollTop: 7, scrollLeft: 0 }
  sessions.save('B.md', 'b')
  expect(sessions.restore('A.md', 'abc', vi.fn())).toBe(true)
  expect(view.state.selection.main).toMatchObject({ anchor: 3, head: 1 })
  expect(view.scrollDOM).toEqual({ scrollTop: 220, scrollLeft: 14 })
  const dispatch = (tr: Transaction) => view.setState(tr.state)
  expect(undo({ state: view.state, dispatch })).toBe(true)
  expect(view.state.sliceDoc()).toBe('A')
  expect(redo({ state: view.state, dispatch })).toBe(true)
  expect(view.state.sliceDoc()).toBe('ABC')
  expect(sessions.restore('B.md', 'b', vi.fn())).toBe(true)
  expect(view.scrollDOM.scrollTop).toBe(7)
  expect(undoDepth(view.state)).toBe(0)
})

it('drops externally modified sessions and evicts the least recent document', () => {
  const { sessions } = setup(2)
  for (const name of ['a', 'b', 'c']) sessions.save(name, 'old')
  expect(sessions.restore('a', 'old', vi.fn())).toBe(false)
  expect(sessions.restore('b', 'changed', vi.fn())).toBe(false)
  expect(sessions.restore('b', 'old', vi.fn())).toBe(false)
  expect(sessions.restore('c', 'old', vi.fn())).toBe(true)
})

it('migrates renamed paths and drops deleted subtrees and incompatible file types', () => {
  const { sessions } = setup()
  sessions.save('/dir/a.md', 'a')
  sessions.save('/dir/b.md', 'b')
  sessions.save('/dir2/c.md', 'c')
  sessions.move('/dir', '/new')
  expect(sessions.restore('/dir/a.md', 'a', vi.fn())).toBe(false)
  expect(sessions.restore('/new/a.md', 'a', vi.fn())).toBe(true)
  sessions.remove('/new')
  expect(sessions.restore('/new/b.md', 'b', vi.fn())).toBe(false)
  expect(sessions.restore('/dir2/c.md', 'c', vi.fn())).toBe(true)
  sessions.save('a.md', 'a')
  sessions.move('a.md', 'a.pdf')
  expect(sessions.restore('a.pdf', 'a', vi.fn())).toBe(false)
})
