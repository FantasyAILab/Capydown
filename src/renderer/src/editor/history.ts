import { isolateHistory } from '@codemirror/commands'
import { EditorSelection, Text, type TransactionSpec } from '@codemirror/state'

export function restoreRevision(length: number, content: string): TransactionSpec {
  return {
    changes: { from: 0, to: length, insert: Text.of(content.split(/\r\n?|\n/)) },
    selection: EditorSelection.cursor(0),
    annotations: isolateHistory.of('full'),
    userEvent: 'input.restore',
    scrollIntoView: true,
  }
}

/** A focused line diff from the current document to a snapshot. Bound work on large rewrites. */
export function compareRevision(current: string, snapshot: string) {
  const a = current.split(/\r\n?|\n/)
  const b = snapshot.split(/\r\n?|\n/)
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (i === a.length && i === b.length) return []
  let x = a.length
  let y = b.length
  while (x > i && y > i && a[x - 1] === b[y - 1]) { x--; y-- }
  const rows: { kind: 'add' | 'remove' | 'same', line: number, text: string }[] = []
  const start = i
  for (let k = Math.max(0, start - 2); k < start; k++)
    rows.push({ kind: 'same', line: k + 1, text: a[k] })
  const width = y - start + 1
  const cells = width * (x - start + 1)
  const lcs = cells <= 500000 ? new Uint32Array(cells) : null
  const at = (p: number, q: number) => (p - start) * width + q - start
  if (lcs) {
    for (let p = x - 1; p >= start; p--)
      for (let q = y - 1; q >= start; q--)
        lcs[at(p, q)] = a[p] === b[q] ? 1 + lcs[at(p + 1, q + 1)] : Math.max(lcs[at(p + 1, q)], lcs[at(p, q + 1)])
  }
  let j = start
  while (i < x || j < y) {
    if (i < x && j < y && a[i] === b[j]) {
      rows.push({ kind: 'same', line: j + 1, text: b[j++] })
      i++
    }
    else if (j === y || (i < x && (!lcs || lcs[at(i + 1, j)] >= lcs[at(i, j + 1)]))) {
      rows.push({ kind: 'remove', line: i + 1, text: a[i++] })
    }
    else {
      rows.push({ kind: 'add', line: j + 1, text: b[j++] })
    }
  }
  for (; j < Math.min(y + 2, b.length); j++)
    rows.push({ kind: 'same', line: j + 1, text: b[j] })
  return rows
}
