import { history, undo, undoDepth } from '@codemirror/commands'
import { EditorState, type TransactionSpec } from '@codemirror/state'
import { expect, it, vi } from 'vitest'
import { batchImages } from '../../src/renderer/src/editor/image-batch'

function setup(doc: string) {
  const view = {
    state: EditorState.create({ doc, extensions: history(), selection: { anchor: doc.length } }),
    dispatch: vi.fn((spec: TransactionSpec) => { view.state = view.state.update(spec).state }),
  }
  return view
}

it('updates parsed URLs once per source in one undoable transaction', async () => {
  const original = '![a](a.png "title") ![](a.png) <img src="b.jpg">\n\n~~~md\n![](code.png)\n~~~\n`![](x)` ![](https://remote)'
  const view = setup(original)
  const upload = vi.fn(async (src: string) => 'https://cdn/' + src)
  const result = await batchImages(view, () => true, upload)
  expect(result).toEqual({ succeeded: 2, failed: 0 })
  expect(upload).toHaveBeenCalledTimes(2)
  expect(view.dispatch).toHaveBeenCalledOnce()
  expect(view.state.sliceDoc()).toBe(original.replaceAll('a.png', 'https://cdn/a.png').replace('b.jpg', 'https://cdn/b.jpg'))
  expect(view.state.selection.main.head).toBe(view.state.doc.length)
  expect(undoDepth(view.state)).toBe(1)
  undo({ state: view.state, dispatch: tr => { view.state = tr.state } })
  expect(view.state.sliceDoc()).toBe(original)
})

it('settles rejected, empty and unresponsive hosts without touching failed links', async () => {
  const view = setup('![](bad) ![](ok) ![](empty) ![](hung)')
  const result = await batchImages(view, () => true, async src => {
    if (src === 'bad') throw new Error('offline')
    if (src === 'hung') return new Promise<string>(() => {})
    return src === 'ok' ? 'https://ok' : ''
  }, 10)
  expect(result).toEqual({ succeeded: 1, failed: 3 })
  expect(view.state.sliceDoc()).toBe('![](bad) ![](https://ok) ![](empty) ![](hung)')
})

it('preserves typing while uploads run and cancels on document switch', async () => {
  const view = setup('![](ok)')
  const pending = batchImages(view, () => true, async () => 'https://ok')
  view.dispatch({ changes: { from: 0, insert: 'typed ' } })
  await pending
  expect(view.state.sliceDoc()).toBe('typed ![](https://ok)')
  const other = setup('![](local)')
  let active = true
  await batchImages(other, () => active, async () => { active = false; return 'https://ok' })
  expect(other.dispatch).not.toHaveBeenCalled()
})
