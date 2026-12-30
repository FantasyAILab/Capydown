import { fuzzyScore } from './markdown-utils'

export function workspaceRelativePath(path: string, root: string) {
  const prefix = root.replace(/\\/g, '/').replace(/\/$/, '') + '/'
  const normalized = path.replace(/\\/g, '/')
  return root && normalized.startsWith(prefix) ? normalized.slice(prefix.length) : normalized
}

export function rankQuickOpen<T extends { name: string, path: string }>(files: T[], query: string, root: string) {
  const matches: { file: T, score: number }[] = []
  for (const file of files) {
    const nameScore = fuzzyScore(query, file.name)
    const pathScore = fuzzyScore(query, workspaceRelativePath(file.path, root))
    if (nameScore < 0 && pathScore < 0) continue
    const score = nameScore < 0 ? pathScore : Math.max(nameScore + 50, pathScore)
    matches.push({ file, score })
  }
  return matches.sort((a, b) => b.score - a.score || a.file.path.localeCompare(b.file.path, 'zh'))
    .slice(0, 50)
    .map(match => match.file)
}
