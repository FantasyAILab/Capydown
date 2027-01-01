import { syntaxTree } from '@codemirror/language'
import { ChangeSet, EditorSelection, EditorState, Transaction, type SelectionRange } from '@codemirror/state'
import type { DecorationSet } from '@codemirror/view'
import { contentBounds } from './format'

type Node = ReturnType<typeof syntaxTree>['topNode']

/** At one screen coordinate Chromium may land on either side of a hidden
 * delimiter. Only normalize wrappers actually hidden in the current view. */
function wrappers(state: EditorState, pos: number, side: 1 | -1, hidden: (a: number, b: number) => boolean) {
  const result: { from: number, to: number, start: number, end: number }[] = []
  for (let node: Node | null = syntaxTree(state).resolveInner(pos, side); node; node = node.parent) {
    const body = contentBounds(node)
    if (body && hidden(node.from, body.from))
      result.push({ from: node.from, to: node.to, start: body.from, end: body.to })
  }
  return result
}

function visibleRange(state: EditorState, range: SelectionRange, hidden: (a: number, b: number) => boolean) {
  let { from, to } = range
  // First trim collapsed markers at both edges, including nested runs like
  // [**x**](url). Each step consumes at least one source character.
  while (from < to) {
    const next = wrappers(state, from, 1, hidden).find(w => w.from === from || w.end === from)
    if (!next) break
    from = next.from === from ? next.start : next.to
  }
  while (from < to) {
    const next = wrappers(state, to, -1, hidden).find(w => w.to === to || w.start === to)
    if (!next) break
    to = next.to === to ? next.end : next.from
  }
  // Include a whole wrapper when the opposite endpoint lies outside it.
  if (from < to) {
    for (const w of wrappers(state, from, 1, hidden))
      if (from === w.start && to > w.to) from = w.from
    for (const w of wrappers(state, to, -1, hidden))
      if (to === w.end && from < w.from) to = w.to
  }
  if (from === range.from && to === range.to) return range
  if (from >= to) return EditorSelection.cursor(range.anchor < range.head ? from : to)
  return range.anchor < range.head ? EditorSelection.range(from, to) : EditorSelection.range(to, from)
}

export function inlineSelection(decorations: (state: EditorState) => DecorationSet, marker: unknown) {
  return EditorState.transactionFilter.of(tr => {
    const state = tr.startState
    const hidden = (a: number, b: number) => {
      let found = false
      decorations(state).between(a, b, (from, to, deco) => {
        if (from === a && to === b && deco === marker) found = true
      })
      return found
    }
    if (!tr.docChanged) {
      if (!tr.isUserEvent('select.pointer') || !tr.selection || tr.selection.main.empty || tr.selection.ranges.length !== 1) return tr
      const range = visibleRange(state, tr.selection.main, hidden)
      return range === tr.selection.main ? tr : [tr, { selection: range }]
    }

    // A replacement spanning e.g. the tail of bold and the start of a link
    // must close the surviving prefix and reopen the surviving suffix.
    const { from, to, empty } = state.selection.main
    if (empty || state.selection.ranges.length !== 1
      || !(tr.isUserEvent('input.type') || tr.isUserEvent('input.paste') || tr.isUserEvent('delete')
        || tr.annotation(Transaction.userEvent) === 'input')) return tr
    let replaced = false
    tr.changes.iterChangedRanges((a, b) => { replaced = a === from && b === to })
    if (!replaced) return tr
    let close = ''
    let open = ''
    for (const w of wrappers(state, from, 1, hidden)) {
      if (from > w.start && from <= w.end && to >= w.to)
        close += state.doc.sliceString(w.end, w.to)
    }
    for (const w of wrappers(state, to, -1, hidden)) {
      if (to < w.end && to >= w.start && from <= w.from)
        open = state.doc.sliceString(w.from, w.start) + open
    }
    if (!close && !open) return tr
    const first = tr.changes.mapPos(from, -1)
    const last = tr.changes.mapPos(to, 1)
    const changes = ChangeSet.of([{ from: first, insert: close }, { from: last, insert: open }], tr.newDoc.length)
    const selection = tr.newSelection.main.empty
      ? EditorSelection.cursor(last + close.length)
      : tr.newSelection.map(changes)
    return [tr, { changes, selection, sequential: true }]
  })
}
