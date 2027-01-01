import { syntaxTree } from '@codemirror/language'
import type { Text, Transaction } from '@codemirror/state'

// Only take the local path for prose. HTML, task boxes, code tools and footnotes
// contain absolute positions. Mapping those decorations alone would leave stale
// click targets. A missing delimiter also excludes tables and fenced blocks.
const prose = new WeakMap<Text, boolean>()
function plainDocument(doc: Text) {
  let plain = prose.get(doc)
  if (plain === undefined) {
    plain = !/[<\[`~|]/.test(doc.toString())
    prose.set(doc, plain)
  }
  return plain
}

const edits = new WeakMap<Transaction, { from: number, to: number } | null>()

/** Repaint one isolated paragraph only when both parses agree on its boundaries. */
export function proseEdit(tr: Transaction) {
  if (!tr.docChanged || tr.reconfigured || !(tr.isUserEvent('input.type') || tr.isUserEvent('delete')))
    return null
  if (!edits.has(tr)) edits.set(tr, paragraph(tr))
  return edits.get(tr)
}

function paragraph(tr: Transaction) {
  const before = tr.startState
  const after = tr.state
  if (before.selection.ranges.length !== 1 || after.selection.ranges.length !== 1
    || before.doc.lines !== after.doc.lines || !plainDocument(before.doc)) return null
  const line = before.doc.lineAt(before.selection.main.head)
  const next = after.doc.line(line.number)
  if (/^\uFEFF?---/.test(before.doc.sliceString(0, 4)) || /^\uFEFF?---/.test(after.doc.sliceString(0, 4))) return null
  if (!line.length || !next.length || after.selection.main.from < next.from || after.selection.main.to > next.to
    || before.selection.main.from < line.from || before.selection.main.to > line.to) return null
  let local = true
  tr.changes.iterChangedRanges((from, to, start, end) => {
    if (from < line.from || to > line.to || start < next.from || end > next.to) local = false
  })
  if (!local || /[<\[`~|]/.test(next.text)) return null
  prose.set(after.doc, true)
  for (const state of [before, after]) {
    const tree = syntaxTree(state)
    if (tree.length !== state.doc.length) return null
    const block = tree.topNode.childAfter(line.from)
    const current = state.doc.line(line.number)
    if (block?.name !== 'Paragraph' || block.from !== current.from || block.to !== current.to)
      return null
  }
  return { from: next.from, to: next.to }
}
