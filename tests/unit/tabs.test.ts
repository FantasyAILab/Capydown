import { createPinia, setActivePinia } from 'pinia'
import { computed, reactive, ref, watch } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import { useTabs } from '../../src/renderer/src/stores/tabs'

const tree = reactive({ currentWorkspacePath: '/notes' })
vi.mock('../../src/renderer/src/stores/fileTree', () => ({ useFileTreeStore: () => tree }))
afterEach(() => vi.unstubAllGlobals())

it('remembers paths and pins across workspace switches, follows folder moves and excludes external files', () => {
  const data = new Map()
  vi.stubGlobal('localStorage', { getItem: data.get.bind(data), setItem: data.set.bind(data) })
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('watch', watch)
  setActivePinia(createPinia())
  const tabs = useTabs()
  for (const path of ['/notes/a.md', '/notes/b.md', '/notes/d/c.md', '/notes/a.md', '/notes/a.png', '/notes2/foo.md'])
    tabs.opened(path)
  tabs.toggle('/notes/b.md')
  tabs.reorder('/notes/d/c.md', '/notes/a.md')
  tabs.move('/notes/d', '/notes/z')
  expect(tabs.items).toHaveLength(4)
  tree.currentWorkspacePath = '/other'
  expect(tabs.items).toEqual([])
  tree.currentWorkspacePath = '/notes'
  expect(tabs.items.map(t => t.path)).toEqual(['/notes/b.md', '/notes/z/c.md', '/notes/a.md'])
  tabs.move('/notes/z')
  expect(tabs.items[0].pinned).toBe(true)
  expect(tabs.items).toHaveLength(2)
})
