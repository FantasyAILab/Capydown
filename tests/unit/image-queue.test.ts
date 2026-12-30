import { EditorState, type TransactionSpec } from '@codemirror/state'
import { expect, it, vi } from 'vitest'
import { finishImage, ImageQueue } from '../../src/renderer/src/editor/image-queue'

function setup() {
  const view = {
    state: EditorState.create({ doc: 'abc', selection: { anchor: 1, head: 2 } }),
    dispatch(spec: TransactionSpec) { this.state = this.state.update(spec).state },
  }
  const active = { path: 'a.md' }
  const inactive = vi.fn(async job => finishImage(view, job))
  const report = vi.fn()
  const queue = new ImageQueue(path => active.path === path ? view : undefined, inactive, report)
  return { view, active, inactive, report, queue }
}

it('reserves distinct places synchronously and keeps the typing cursor intact', async () => {
  const { view, queue } = setup()
  let resolve!: (value: string) => void
  const first = new Promise<string>(done => { resolve = done })
  const second = vi.fn(async () => 'two')
  queue.enqueue('a.md', 'same', () => first)
  const done = queue.enqueue('a.md', 'same', second)
  expect(view.state.sliceDoc().match(/capydown-uploading:/g)).toHaveLength(2)
  view.dispatch({ changes: { from: 0, insert: 'text' }, selection: { anchor: 4 } })
  await Promise.resolve()
  expect(second).not.toHaveBeenCalled()
  resolve('one')
  await done
  expect(view.state.sliceDoc()).toBe('texta![](one)![](two)c')
  expect(view.state.selection.main.head).toBe(4)
})

it('routes completions exclusively to the original document after switching', async () => {
  const { view, queue, active, inactive } = setup()
  const done = queue.enqueue('a.md', 'image', async () => 'ok')
  active.path = 'b.md'
  await done
  expect(inactive).toHaveBeenCalledWith(expect.objectContaining({ docPath: 'a.md' }))
  expect(view.state.sliceDoc()).toBe('a![](ok)c')
})

it('cleans up a failed upload and continues the queue', async () => {
  const { view, queue, report } = setup()
  queue.enqueue('a.md', 'bad', async () => { throw new Error('offline') })
  await queue.enqueue('a.md', 'good', async () => 'ok')
  expect(report).toHaveBeenCalledOnce()
  expect(view.state.sliceDoc()).toBe('a![](ok)c')
})

it('respects deletion of a placeholder', async () => {
  const { view, queue } = setup()
  const done = queue.enqueue('a.md', 'image', async () => 'ok')
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: 'changed' } })
  await done
  expect(view.state.sliceDoc()).toBe('changed')
})
