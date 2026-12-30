import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { expect, it } from 'vitest'
import { readOnlyDocument } from '../../src/renderer/src/editor/read-only'
import { fileTypeOf, isWritableDocument, stripMarkdownExtension } from '../../src/shared/file-types'

it('uses the final extension across path styles', () => {
  expect(stripMarkdownExtension('a.md.MKDN')).toBe('a.md')
  expect(isWritableDocument('notes.md\\README')).toBe(false)
  expect(fileTypeOf('doc.md/page.PNG')).toBe('image')
  expect(fileTypeOf('doc.md/page.PDF')).toBe('pdf')
})

it('blocks keyboard and programmatic changes while allowing selection', () => {
  const state = EditorState.create({ doc: 'original', extensions: readOnlyDocument })
  expect(state.readOnly).toBe(true)
  expect(state.facet(EditorView.editable)).toBe(false)
  expect(state.update({ changes: { from: 0, insert: 'x' } }).docChanged).toBe(false)
  expect(state.update(state.replaceSelection('x')).docChanged).toBe(false)
  expect(state.update({ selection: { anchor: 3 } }).state.selection.main.head).toBe(3)
})
