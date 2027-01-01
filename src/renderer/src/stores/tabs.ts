import { defineStore } from 'pinia'
import { isMarkdownFile, isSameOrDescendant } from '../../../shared/file-types'
import { useFileTreeStore } from './fileTree'

export interface FileTab { path: string, pinned: boolean }

export function remapTabs(tabs: FileTab[], oldPath: string, newPath?: string) {
  const result = new Map<string, FileTab>()
  for (const tab of tabs) {
    let path = tab.path
    if (isSameOrDescendant(path, oldPath)) {
      if (!newPath) continue
      path = newPath + path.slice(oldPath.length)
    }
    if (isMarkdownFile(path) && !result.has(path)) result.set(path, { path, pinned: tab.pinned })
  }
  return [...result.values()]
}

// Inactive tabs are paths only. Opening always goes through the version-checked document loader.
export const useTabs = defineStore('documentTabs', () => {
  const tree = useFileTreeStore()
  const items = ref<FileTab[]>([])
  const key = computed(() => 'lb-tabs:' + tree.currentWorkspacePath)
  watch(key, (value) => {
    try {
      const rows = JSON.parse(localStorage.getItem(value) || '[]')
      items.value = rows.filter((row: FileTab) => typeof row.path === 'string' && typeof row.pinned === 'boolean'
        && isMarkdownFile(row.path) && isSameOrDescendant(row.path, tree.currentWorkspacePath))
    }
    catch { items.value = [] }
  }, { immediate: true, flush: 'sync' })

  function update(next: FileTab[]) {
    items.value = next
    try {
      localStorage.setItem(key.value, JSON.stringify(next.filter(tab => isSameOrDescendant(tab.path, tree.currentWorkspacePath))))
    }
    catch { /* Tabs remain usable when local storage is full. */ }
  }

  function opened(path: string) {
    if (!isMarkdownFile(path) || items.value.some(tab => tab.path === path)) return
    update([...items.value, { path, pinned: false }])
  }

  function toggle(path: string) {
    update(items.value.map(tab => tab.path === path ? { path, pinned: !tab.pinned } : tab)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned)))
  }

  function reorder(path: string, target: string) {
    const next = [...items.value]
    const from = next.findIndex(tab => tab.path === path)
    const to = next.findIndex(tab => tab.path === target)
    if (from < 0 || to < 0 || next[from].pinned !== next[to].pinned) return
    next.splice(to, 0, ...next.splice(from, 1))
    update(next)
  }

  function move(from: string, to?: string) { update(remapTabs(items.value, from, to)) }
  return { items, opened, toggle, reorder, move }
})
