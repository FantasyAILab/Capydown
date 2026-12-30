import type { Text } from '@codemirror/state'
import type { WorkspaceMatch } from '../../../shared/workspace-search'

// Disk offsets include CRLF pairs. CodeMirror uses one position per line break.
export function workspaceSelection(doc: Text, match: WorkspaceMatch) {
  if (match.line < 1 || match.line > doc.lines) return null
  const line = doc.line(match.line)
  const offset = match.column - 1
  if (offset < 0 || match.length <= 0 || offset + match.length > line.length
    || !line.text.startsWith(match.hit, offset)) return null
  const anchor = line.from + offset
  return { anchor, head: anchor + match.length }
}
