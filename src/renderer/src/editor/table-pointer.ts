import { EditorSelection, EditorState, type Range, type SelectionRange } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'
import { htmlContainers } from './html-preview'
import { tablePointerPosition, tables } from './table-editing'

/** Grid cells can occupy a different visual row from their Markdown source. */
export function tablePointerRange(view: EditorView, event: MouseEvent, clicks = 1): SelectionRange | null {
  const cell = event.target instanceof Element ? event.target.closest('.cm-lp-html-cell') : null
  if (cell && view.contentDOM.contains(cell)) {
    const start = view.posAtDOM(cell, 0)
    const end = view.posAtDOM(cell, cell.childNodes.length)
    if (clicks >= 3) return EditorSelection.range(start, end)
    const hit = cell.ownerDocument.caretRangeFromPoint(event.clientX, event.clientY)
    const rect = cell.getBoundingClientRect()
    const pos = hit && cell.contains(hit.startContainer)
      ? view.posAtDOM(hit.startContainer, hit.startOffset)
      : event.clientX < rect.left + rect.width / 2 ? start : end
    const word = clicks === 2 && view.state.wordAt(pos)
    return word ? EditorSelection.range(Math.max(start, word.from), Math.min(end, word.to)) : EditorSelection.cursor(pos)
  }
  const pos = tablePointerPosition(view, event)
  if (pos == null) return null
  return (clicks === 2 && view.state.wordAt(pos)) || EditorSelection.cursor(pos)
}

/** Use the same rendered bounds as the grid, including quoted/list prefixes. */
function grids(state: EditorState) {
  return [state.field(tables).wrappers, state.field(htmlContainers).grids]
}

// Inside a cell, keep character selection. A cross-block selection must own
// the entire grid, otherwise replacing it leaves half a row or a dangling tag.
function acrossTables(state: EditorState, range: SelectionRange) {
  if (range.empty) return range
  let { from, to } = range
  for (const set of grids(state)) {
    set.between(from, from, (a, b) => {
      if (a < from && from < b && to > b) from = a
    })
    set.between(to, to, (a, b) => {
      if (from < a && a < to && to < b) to = b
    })
  }
  if (from === range.from && to === range.to) return range
  return range.anchor < range.head ? EditorSelection.range(from, to) : EditorSelection.range(to, from)
}

function imageRange(view: EditorView, event: MouseEvent, clicks = 1) {
  const image = event.target instanceof Element && event.target.closest<HTMLElement>('[data-image-length]')
  if (!image || !view.contentDOM.contains(image)) return null
  const from = view.posAtDOM(image)
  const to = from + Number(image.dataset.imageLength)
  if (clicks === 2 && image.classList.contains('cm-lp-image'))
    return EditorSelection.cursor(from + 2)
  return EditorSelection.range(from, to)
}

/** A measured Markdown line can lag behind the layout of preceding HTML,
 * images or tall grids. Resolve visible glyphs in their real DOM text node
 * before falling back to the editor's virtual line geometry for empty space. */
export function renderedPointerRange(view: EditorView, event: MouseEvent, clicks = 1): SelectionRange | null {
  const grid = imageRange(view, event, clicks) ?? tablePointerRange(view, event, clicks)
  if (grid) return grid
  const hit = view.contentDOM.ownerDocument.caretRangeFromPoint(event.clientX, event.clientY)
  const node = hit?.startContainer
  if (!hit || !node || node.nodeType !== Node.TEXT_NODE || !view.contentDOM.contains(node)
    || node.parentElement?.closest('[contenteditable="false"], .cm-lp-table-row, .cm-lp-html-grid'))
    return null
  const pos = view.posAtDOM(node, hit.startOffset)
  if (clicks >= 3) {
    const line = view.state.doc.lineAt(pos)
    return EditorSelection.range(line.from, Math.min(view.state.doc.length, line.to + 1))
  }
  if (clicks === 2) return view.state.wordAt(pos)
  return EditorSelection.cursor(pos, hit.startOffset === node.textContent?.length ? -1 : 1)
}

const pointer = EditorView.mouseSelectionStyle.of((view, start) => {
  if (start.button !== 0 || start.metaKey || start.ctrlKey || start.altKey) return null
  const first = renderedPointerRange(view, start, start.detail)
  if (!first && start.detail !== 1) return null

  function rangeAt(event: MouseEvent): SelectionRange {
    const hit = renderedPointerRange(view, event, start.detail)
    if (hit) return hit
    const { pos, assoc } = view.posAndSideAtCoords({ x: event.clientX, y: event.clientY }, false)
    return (start.detail === 2 && view.state.wordAt(pos)) || EditorSelection.cursor(pos, assoc)
  }

  let anchor = first ?? rangeAt(start)
  let initial = view.state.selection
  return {
    get(event, extend, multiple) {
      const head = event === start ? anchor : rangeAt(event)
      if (extend) return initial.replaceRange(initial.main.extend(head.from, head.to, head.assoc))
      const range = anchor.eq(head) ? head : head.from < anchor.from
        ? EditorSelection.range(anchor.to, head.from)
        : EditorSelection.range(anchor.from, head.to)
      return multiple ? initial.addRange(range) : EditorSelection.create([range])
    },
    update(update) {
      if (update.docChanged) {
        anchor = anchor.map(update.changes)
        initial = initial.map(update.changes)
      }
    },
  }
})

const selected = Decoration.line({ class: 'cm-lp-table-selected' })

export const tableMouseSelection = [
  pointer,
  EditorState.transactionFilter.of(tr => {
    if (!tr.selection || tr.docChanged || !tr.isUserEvent('select') || tr.selection.ranges.length !== 1)
      return tr
    const range = acrossTables(tr.startState, tr.selection.main)
    return range === tr.selection.main ? tr : [tr, { selection: range }]
  }),
  EditorView.decorations.of(({ state }) => {
    const { from, to, empty } = state.selection.main
    if (empty) return Decoration.none
    const lines: Range<Decoration>[] = []
    for (const set of grids(state)) {
      set.between(from, to, (start, end) => {
        if (from > start || end > to) return
        const last = state.doc.lineAt(end).number
        for (let n = state.doc.lineAt(start).number; n <= last; n++)
          lines.push(selected.range(state.doc.line(n).from))
      })
    }
    return Decoration.set(lines, true)
  }),
]
