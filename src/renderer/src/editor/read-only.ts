import { EditorState, type Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'

/** Also block programmatic edits (formatting, snippets, table commands). */
export const readOnlyDocument: Extension = [
  EditorState.readOnly.of(true),
  EditorView.editable.of(false),
  EditorState.changeFilter.of(transaction => !transaction.docChanged),
]
