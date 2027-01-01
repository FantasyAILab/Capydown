import { history, undo } from '@codemirror/commands'
import { EditorState, RangeSet } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { parseHTML } from 'linkedom'
import { expect, it, vi } from 'vitest'
import { createDocumentState } from '../../src/renderer/src/editor'
import { compareRevision, restoreRevision } from '../../src/renderer/src/editor/history'
import { buildLivePreviewDecorations } from '../../src/renderer/src/editor/live-preview'
import { proseEdit } from '../../src/renderer/src/editor/prose-edit'
import { publishFields, rememberFields } from '../../src/renderer/src/editor/publish-fields'
import { prepareImagesForCopy } from '../../src/renderer/src/editor/publish-images'

it('keeps incremental decorations equivalent to a full parse across Chinese composition', ({ onTestFinished }) => {
  // CodeMirror yields after 20 ms of wall time. A busy runner can otherwise
  // leave this tiny fixture partially parsed and exercise the fallback instead.
  const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now())
  onTestFinished(() => { clock.mockRestore() })
  let state = createDocumentState('# 标题\n\n今天**出发**\n\n## 下文\n\n结语')
  state = state.update({ selection: { anchor: state.doc.line(3).to } }).state
  const index = state.facet(EditorView.decorations).findIndex(deco =>
    typeof deco !== 'function' && RangeSet.eq([deco], [buildLivePreviewDecorations(state)]))
  for (const text of ['了', '！', ' *斜体*', ' 中文']) {
    const tr = state.update(state.replaceSelection(text), { userEvent: 'input.type.compose' })
    expect(proseEdit(tr)).toMatchObject({ from: state.doc.line(3).from })
    state = tr.state
    const actual = state.facet(EditorView.decorations)[index]
    expect(typeof actual !== 'function' && RangeSet.eq([actual], [buildLivePreviewDecorations(state)])).toBe(true)
  }
})

it.each(['# 标题', '文字\n换行', '正文\n\n- [ ] 任务', '正文\n\n<details>', '正文\n\n| x |', '正文\n\n~~~'])('uses full parsing for %s', doc => {
  const state = createDocumentState(doc)
  expect(proseEdit(state.update(state.replaceSelection('文'), { userEvent: 'input.type' }))).toBeNull()
})

it('compares lines and restores as one isolated undo step, keeping the current line separator', () => {
  expect(compareRevision('a\nB\nc', 'a\r\nb\r\nc').map(r => [r.kind, r.text])).toEqual([
    ['same', 'a'], ['remove', 'B'], ['add', 'b'], ['same', 'c'],
  ])
  expect(compareRevision('a\n', 'a\r\n')).toEqual([])
  const original = EditorState.create({ doc: 'A', extensions: [history(), EditorState.lineSeparator.of('\r\n')] })
  const edited = original.update({ changes: { from: 1, insert: 'B' }, userEvent: 'input.type' }).state
  let state = edited.update(restoreRevision(edited.doc.length, '旧\n稿')).state
  expect(state.sliceDoc()).toBe('旧\r\n稿')
  expect(undo({ state, dispatch: tr => { state = tr.state } })).toBe(true)
  expect(state.sliceDoc()).toBe('AB')
})

it('remembers only overridden publication fields for this path, respecting fresh YAML and H1', () => {
  let data = ''
  const storage = { getItem: () => data, setItem: (_: string, v: string) => { data = v } } as Storage
  const source = '---\ntitle: 河岸\nauthor: 小白\ntags: [随笔, 周末]\ndescription: 散步\n---\n# 第一章'
  const { defaults, values } = publishFields(source, 'a', storage)
  expect(values).toEqual({ title: '河岸', author: '小白', tags: '随笔, 周末', summary: '散步' })
  rememberFields(storage, 'a', defaults, { ...values, summary: '周日' })
  expect(publishFields('# 新标题', 'a', storage).values).toMatchObject({ title: '新标题', summary: '周日' })
  expect(publishFields('# 新标题', 'b', storage).values.summary).toBe('')
  expect(publishFields('---\ntitle: [\n---\n# 备用', 'b', storage).values.title).toBe('备用')
})

function article(...images: string[]) {
  const { document } = parseHTML('<html><body>' + images.map(src => '<img src="' + src + '">').join('') + '</body></html>')
  return document.body
}

it('asks before upload, deduplicates, retries only failures and changes only the copy', async () => {
  const original = article('a.png', 'b.png', 'a.png', 'https://example.org/r.png')
  const clone = original.cloneNode(true) as HTMLElement
  const upload = vi.fn(async (src: string) => 'https://example.org/' + src).mockRejectedValueOnce(Error())
  const confirm = vi.fn(() => true)
  expect(await prepareImagesForCopy(clone, () => true, { host: 'test', upload }, confirm)).toBe(true)
  expect(upload.mock.calls.flat()).toEqual(['a.png', 'b.png', 'a.png'])
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(original.querySelector('img')?.getAttribute('src')).toBe('a.png')
  expect(clone.querySelector('img')?.getAttribute('src')).toBe('https://example.org/a.png')
})

it('can cancel local image copying, refuses placeholders and abandons stale uploads', async () => {
  const upload = vi.fn(async () => 'https://example.org/a.png')
  const destination = { host: 'test', upload }
  const copy = article('a.png')
  expect(await prepareImagesForCopy(copy, () => true, destination, () => false)).toBe(false)
  expect(upload).not.toHaveBeenCalled()
  await expect(prepareImagesForCopy(article('capydown-uploading://1'), () => true, destination, () => true)).rejects.toThrow('上传')
  expect(await prepareImagesForCopy(copy, () => false, destination, () => true)).toBe(false)
  expect(copy.querySelector('img')?.getAttribute('src')).toBe('a.png')
})
