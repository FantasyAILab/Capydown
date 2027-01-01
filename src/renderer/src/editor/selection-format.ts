import { syntaxTree } from '@codemirror/language'
import { EditorSelection, type EditorState, type SelectionRange, type TransactionSpec } from '@codemirror/state'
import { contentBounds, toggleInline, toggleInlineRuns } from './format'
import { livePreviewField } from './live-preview'
import { rowCells, setTableCellSelection, type TableCellPoint } from './table-commands'
import { selectedCellRange } from './table-editing'

/** Keep block commands out of tables and never wrap a mixed selection in
 * one pair of Markdown delimiters. A selected image uses its own toolbar. */
export function formatScope(state: EditorState) {
  const { from, to, empty } = state.selection.main
  const cells = selectedCellRange(state)
  let table = !!cells
  let image = false
  let object = false
  let html = false
  let withinHtml = false
  let partial = false
  syntaxTree(state).iterate({
    from, to,
    enter(ref): boolean | void {
      if (!empty && (ref.to <= from || ref.from >= to)) return false
      if (!empty && contentBounds(ref.node)
        && (ref.from < from && from < ref.to && to > ref.to || from < ref.from && ref.from < to && to < ref.to))
        partial = true
      if (ref.name === 'Table') table = true
      if (ref.name === 'HTMLBlock') {
        html = true
        withinHtml = ref.from <= from && to <= ref.to
        return false
      }
      if (ref.name === 'Image' || (ref.name === 'HTMLTag' && /^<img\b/i.test(state.doc.sliceString(ref.from, ref.to)))) {
        if (from <= ref.from && ref.to <= to) image = true
        if (from === ref.from && to === ref.to) object = true
        return false
      }
    },
  })
  if (withinHtml && !empty) {
    state.field(livePreviewField, false)?.between(from, to, (a, b, deco) => {
      if (a === from && b === to && deco.spec.image) object = true
    })
  }
  const multiline = state.doc.lineAt(from).number !== state.doc.lineAt(to).number
  return {
    object,
    withinHtml,
    block: !table && !image && !html,
    link: !multiline && !cells && !image && !html,
    split: !!cells || image || multiline || html || partial,
  }
}

const htmlStyles: Record<string, string[]> = {
  '**': ['strong', 'b'], '*': ['em', 'i'], '~~': ['del', 's'], '`': ['code'],
}

/** Markdown emphasis is literal text in an HTML block. Use the renderer's
 * tag boundaries so a caption can be styled without touching its image,
 * link attributes, cell delimiters or line breaks. */
function formatHtmlText(state: EditorState, marker: string): TransactionSpec {
  const tags = htmlStyles[marker]
  const decorations = state.field(livePreviewField, false)
  const { from, to } = state.selection.main
  if (!tags || !decorations || from === to) return {}
  const hidden: { from: number, to: number }[] = []
  decorations.between(from, to, (a, b, deco) => {
    if (a < b && deco.spec.htmlKind && deco.spec.htmlKind !== 'entity')
      hidden.push({ from: a, to: b })
  })
  const runs: { from: number, to: number, tag?: string }[] = []
  let cursor = from
  function take(end: number) {
    if (cursor >= end) return
    const text = state.doc.sliceString(cursor, end)
    const body = text.trim()
    if (!body) return
    const a = cursor + text.indexOf(body)
    const b = a + body.length
    const tag = tags.find(name => state.doc.sliceString(Math.max(0, a - name.length - 2), a) === '<' + name + '>'
      && state.doc.sliceString(b, b + name.length + 3) === '</' + name + '>')
    runs.push({ from: a, to: b, tag })
  }
  for (const part of hidden.sort((a, b) => a.from - b.from)) {
    take(Math.min(part.from, to))
    cursor = Math.max(cursor, part.to)
  }
  take(to)
  const remove = runs.every(run => run.tag)
  const changes = state.changes(runs.flatMap(({ from, to, tag }) => {
    if (tag && remove) return [{ from: from - tag.length - 2, to: from, insert: '' }, { from: to, to: to + tag.length + 3, insert: '' }]
    if (tag) return []
    return [{ from, to: from, insert: '<' + tags[0] + '>' }, { from: to, to, insert: '</' + tags[0] + '>' }]
  }))
  return { changes, selection: state.selection.map(changes) }
}

const structural = new Set([
  'Image', 'HTMLBlock', 'HTMLTag', 'TableDelimiter', 'HeaderMark', 'ListMark', 'QuoteMark',
  'TaskMarker', 'HorizontalRule', 'FencedCode', 'CodeBlock', 'BlockMath', 'InlineMath',
])

/** Split at line breaks, Markdown structure and visible object boundaries.
 * The syntax tree distinguishes escaped pipes in cells from real delimiters. */
function textRuns(state: EditorState, start: number, end: number) {
  const runs: SelectionRange[] = []
  let cursor = start
  function take(until: number) {
    while (cursor < until) {
      const stop = Math.min(until, state.doc.lineAt(cursor).to)
      const raw = state.doc.sliceString(cursor, stop)
      const body = raw.trim()
      if (body) {
        const pos = cursor + raw.indexOf(body)
        runs.push(EditorSelection.range(pos, pos + body.length))
      }
      cursor = stop < until ? stop + 1 : stop
    }
  }
  syntaxTree(state).iterate({
    from: start, to: end,
    enter(ref): boolean | void {
      if (ref.to <= cursor || ref.from >= end) return false
      if (structural.has(ref.name)) {
        take(ref.from)
        cursor = ref.to
        return false
      }
      // A partial emphasis or link cannot be surrounded by markers extending
      // into its neighbor. Split at the two text-facing edges of its wrapper.
      const body = contentBounds(ref.node)
      if (body && (ref.from < start || ref.to > end || ref.name === 'Link')) {
        take(ref.from)
        cursor = Math.max(cursor, body.from)
        take(Math.min(body.to, end))
        cursor = ref.to
        return false
      }
    },
  })
  take(end)
  return runs
}

export function formatInlineSelection(state: EditorState, marker: string): TransactionSpec {
  const { from, to } = state.selection.main
  const cells = selectedCellRange(state)
  if (!cells) {
    const scope = formatScope(state)
    if (scope.withinHtml) return formatHtmlText(state, marker)
    if (!scope.split) return toggleInline(state, marker)
    return toggleInlineRuns(state, textRuns(state, from, to), marker)
  }

  const runs: SelectionRange[] = []
  for (let n = cells.top; n <= cells.bottom; n++) {
    const row = rowCells(state, cells.rows[n])
    for (const cell of row.slice(cells.left, cells.right + 1))
      runs.push(...textRuns(state, cell.start, cell.end))
  }
  const edit = toggleInlineRuns(state, runs, marker)
  const map = (point: TableCellPoint) => ({ ...point, pos: edit.changes.mapPos(point.pos, -1) })
  const { anchor, head } = cells.selection
  return { ...edit, effects: setTableCellSelection.of({ anchor: map(anchor), head: map(head) }) }
}
