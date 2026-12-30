import { readFile, readdir, stat } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { isUtf8 } from 'node:buffer'
import { isMarkdownFile } from '../shared/file-types'
import type { WorkspaceMatch, WorkspaceQuery, WorkspaceResults } from '../shared/workspace-search'

const MAX_RESULTS = 500
const MAX_BYTES = 16 * 1024 * 1024

function matcher(query: WorkspaceQuery) {
  const source = query.regex ? query.text : query.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const word = '[\\p{L}\\p{N}\\p{M}_]'
  const pattern = query.wholeWord ? `(?<!${word})(?:${source})(?!${word})` : source
  return new RegExp(pattern, query.caseSensitive ? 'gu' : 'giu')
}

export async function searchWorkspace(root: string, query: WorkspaceQuery): Promise<WorkspaceResults> {
  const result: WorkspaceResults = { files: [], truncated: false, skipped: 0 }
  if (!root || !query.text.trim() || /[\r\n]/.test(query.text)) return result
  const pattern = matcher(query)
  let count = 0
  const directories = [root]
  for (const dir of directories) {
    const entries = await readdir(dir, { withFileTypes: true }).catch((error) => {
      if (dir === root) throw error
      result.skipped++
      return []
    })
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue
      const path = join(dir, entry.name)
      if (entry.isDirectory()) directories.push(path)
      if (!entry.isFile() || !isMarkdownFile(path)) continue

      let bytes: Buffer
      try {
        if ((await stat(path)).size > MAX_BYTES) {
          result.skipped++
          continue
        }
        bytes = await readFile(path)
      }
      catch {
        result.skipped++
        continue
      }
      if (bytes.includes(0) || !isUtf8(bytes)) continue
      const lines = bytes.toString('utf8').split(/\r\n?|\n/)
      const matches: WorkspaceMatch[] = []
      for (const [index, line] of lines.entries()) {
        for (const match of line.matchAll(pattern)) {
          const start = match.index!
          const length = match[0].length
          if (!length) continue
          if (count === MAX_RESULTS) {
            result.truncated = true
            return result
          }
          if (!matches.length) result.files.push({ path, relativePath: relative(root, path), matches })
          matches.push({
            line: index + 1, column: start + 1, length,
            before: line.slice(Math.max(0, start - 45), start),
            hit: match[0].slice(0, 120),
            after: line.slice(start + length, start + length + 65),
          })
          count++
        }
      }
    }
  }
  return result
}
