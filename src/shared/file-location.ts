import { fileStem } from './file-types'

/** The renderer also runs on Windows, where path-browserify is POSIX only.
 * Never strip an unrelated directory that happens to share a prefix. */
export function workspaceRelativePath(file: string, root: string): string | null {
  if (!file || !root) return null
  const windows = /^[a-z]:[\\/]|^\\\\/i.test(root)
  const normalize = (value: string) => windows ? value.replaceAll('\\', '/') : value
  const path = normalize(file)
  const base = normalize(root).replace(/\/+$/, '')
  const key = (value: string) => windows ? value.toLowerCase() : value
  if (!key(path).startsWith(key(base) + '/')) return null
  const relative = path.slice(base.length + 1)
  return !relative || relative.split('/').some(part => !part || part === '..' || part === '.') ? null : relative
}

/** Only duplicate tab names need a directory. Include enough ancestors to
 * distinguish e.g. two projects that both have a docs/README.md. */
export function tabLabels(paths: readonly string[]) {
  const groups = new Map<string, string[]>()
  for (const path of paths) {
    const name = fileStem(path)
    const group = groups.get(name)
    if (group) group.push(path)
    else groups.set(name, [path])
  }
  const labels = new Map<string, string>()
  for (const [name, group] of groups) {
    if (group.length === 1) {
      labels.set(group[0], name)
      continue
    }
    const parents = group.map(path => path.split(/[\\/]/).slice(0, -1))
    const folders = parents.map(parts => parts.join('/'))
    parents.forEach((parts, index) => {
      let depth = 1
      const suffix = (dirs: string[]) => dirs.slice(-depth).join('/') || '/'
      while (depth < parts.length && parents.some((other, i) => folders[i] !== folders[index] && suffix(other) === suffix(parts)))
        depth++
      const sameFolder = folders.some((other, i) => i !== index && other === folders[index])
      const label = sameFolder ? group[index].split(/[\\/]/).pop() : name
      labels.set(group[index], `${label} · ${suffix(parts)}`)
    })
  }
  return labels
}
