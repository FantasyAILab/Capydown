import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive, ref, watch } from 'vue'
import { createPinia, defineStore, setActivePinia } from 'pinia'
import type { FileNode } from '../../src/renderer/src/types'

const file = (path: string, type: FileNode['type'] = 'file'): FileNode => ({
  id: path, name: path.split('/').pop()!, type, path,
})

function deferred<T>(): { resolve: (result: T) => void, promise: Promise<T> } {
  let resolve!: (result: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { resolve, promise }
}

const read = vi.fn<[string, boolean], Promise<FileNode[]>>()

async function stores() {
  const { useWorkspaceStore } = await import('../../src/renderer/src/stores/workspace')
  const { useFileTreeStore } = await import('../../src/renderer/src/stores/fileTree')
  return { workspace: useWorkspaceStore(), tree: useFileTreeStore() }
}

describe('workspace file tree', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    for (const [name, value] of Object.entries({ computed, reactive, ref, watch, defineStore }))
      vi.stubGlobal(name, value)
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify({
        workspaces: ['/A', '/B'].map(path => ({ path, id: path, name: path })),
        currentWorkspaceId: '/A',
        recentWorkspaceIds: [],
      }),
      setItem: vi.fn(),
    })
    read.mockReset()
    vi.stubGlobal('window', { $api: { readDirectoryTree: read } })
  })
  afterEach(() => { vi.unstubAllGlobals() })

  it.each([
    ['notes.md', 'draft', 'draft.md'],
    ['notes.markdown', 'draft', 'draft.markdown'],
    ['cover.png', 'banner', 'banner.png'],
    ['book.PDF', 'guide', 'guide.PDF'],
    ['README', 'LICENSE', 'LICENSE'],
    ['notes.md', 'draft.md', 'draft.md'],
    ['notes.md', 'draft.markdown', 'draft.markdown'],
    ['notes.md', 'draft.txt', 'draft.txt'],
    ['cover.png', 'banner.jpg', 'banner.jpg'],
    ['.env', 'config', 'config'],
  ])('renames %s to %s as %s', async (original, input, expected) => {
    read.mockResolvedValue([])
    vi.stubGlobal('toast', { success: vi.fn(), error: vi.fn() })
    const renameFile = vi.fn().mockResolvedValue('/A/' + expected)
    Object.assign(window, { confirm: vi.fn(() => true) })
    Object.assign(window.$api, { renameFile })
    const { tree } = await stores()
    expect(await tree.renameNode(file('/A/' + original), input)).toBe('/A/' + expected)
    expect(renameFile).toHaveBeenCalledWith('/A/' + original, expected)
  })

  it('allows cancelling an explicit extension change', async () => {
    read.mockResolvedValue([])
    const renameFile = vi.fn()
    Object.assign(window, { confirm: vi.fn(() => false) })
    Object.assign(window.$api, { renameFile })
    const { tree } = await stores()
    expect(await tree.renameNode(file('/A/cover.png'), 'draft.md')).toBe('')
    expect(renameFile).not.toHaveBeenCalled()
  })

  it('requests versioned reads and forwards the baseline and conflict unchanged', async () => {
    read.mockResolvedValue([])
    const snapshot = { content: 'text', fingerprint: 'version' }
    const conflict = { ok: false, conflict: true, diskContent: 'external', diskFingerprint: 'other' }
    const readFile = vi.fn().mockResolvedValue(snapshot)
    const updateFile = vi.fn().mockResolvedValue(conflict)
    Object.assign(window.$api, { readFile, updateFile })
    const { tree } = await stores()
    expect(await tree.readFileContent('/A/file.md')).toEqual(snapshot)
    expect(readFile).toHaveBeenCalledWith('/A/file.md', true)
    expect(await tree.updateFileContent('/A/file.md', 'local', 'version')).toEqual(conflict)
    expect(updateFile).toHaveBeenCalledWith('/A/file.md', 'local', 'version')
  })

  it.each(['abort', 'keep-both', 'replace'])('respects the transfer conflict choice %s', async (strategy) => {
    read.mockResolvedValue([])
    const copyFile = vi.fn().mockResolvedValueOnce({ ok: false, conflict: true, canReplace: true })
      .mockResolvedValueOnce({ ok: true, path: '/A/sub/actual.md' })
    const resolveTransferConflict = vi.fn().mockResolvedValue(strategy)
    Object.assign(window.$api, { copyFile, resolveTransferConflict })
    vi.stubGlobal('toast', { success: vi.fn(), error: vi.fn() })
    const { tree } = await stores()
    await tree.rootNodes()
    const result = await tree.copyNode(file('/A/a.md'), file('/A/sub', 'folder'))
    expect(resolveTransferConflict).toHaveBeenCalledWith('/A/sub/a.md', true)
    if (strategy === 'abort') {
      expect(copyFile).toHaveBeenCalledTimes(1)
      expect(toast.success).not.toHaveBeenCalled()
      expect(result).toBe('')
    }
    else {
      expect(copyFile).toHaveBeenLastCalledWith('/A/a.md', '/A/sub/a.md', strategy)
      expect(result).toBe('/A/sub/actual.md')
    }
  })

  it('ignores a superseded read even after switching back to the same workspace', async () => {
    const first = deferred<FileNode[]>()
    const second = deferred<FileNode[]>()
    read.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
      .mockResolvedValueOnce([file('/A/current.md')])
    const { tree, workspace } = await stores()
    workspace.setCurrentWorkspace('/B')
    workspace.setCurrentWorkspace('/A')
    await tree.rootNodes()
    first.resolve([file('/A/obsolete.md')])
    second.resolve([file('/B/other.md')])
    await Promise.all([first.promise, second.promise])
    expect(tree.fileTree.map(n => n.path)).toEqual(['/A/current.md'])
    expect(read.mock.calls).toEqual([['/A', true], ['/B', true], ['/A', true]])
    expect(tree.readyWorkspace).toBe('/A')
    expect(tree.isLoading).toBe(false)
  })

  it('signals a successful reload when switching back to the already loaded workspace', async () => {
    read.mockResolvedValueOnce([file('/A/old.md')])
    const { tree, workspace } = await stores()
    await tree.rootNodes()
    const initialRevision = tree.readyWorkspaceRevision
    const pendingB = deferred<FileNode[]>()
    const pendingA = deferred<FileNode[]>()
    read.mockReturnValueOnce(pendingB.promise).mockReturnValueOnce(pendingA.promise)

    workspace.setCurrentWorkspace('/B')
    workspace.setCurrentWorkspace('/A')
    const currentLoad = tree.rootNodes()
    pendingB.resolve([file('/B/other.md')])
    pendingA.resolve([file('/A/current.md')])
    await currentLoad

    expect(tree.readyWorkspace).toBe('/A')
    expect(tree.readyWorkspaceRevision).toBe(initialRevision + 1)
    expect(tree.fileTree.map(node => node.path)).toEqual(['/A/current.md'])
  })

  it('restores a deep file via its own ancestors and reads a folder once for overlapping requests', async () => {
    const levels: Record<string, FileNode[]> = {
      '/A': [file('/A/docs', 'folder'), file('/A/other', 'folder')],
      '/A/docs': [file('/A/docs/sub', 'folder')],
      '/A/docs/sub': [file('/A/docs/sub/last.md')],
      '/A/other': [file('/A/other/extra.md')],
    }
    read.mockImplementation(async path => levels[path]!)
    const { tree } = await stores()
    await tree.rootNodes()
    expect(read).toHaveBeenCalledTimes(1)
    const path = '/A/docs/sub/last.md'
    const [one, two] = await Promise.all([tree.findPath(path), tree.findPath(path)])
    expect(one?.path).toBe(path)
    expect(two?.path).toBe(path)
    expect(read.mock.calls.map(call => call[0])).toEqual(['/A', '/A/docs', '/A/docs/sub'])
    await tree.indexWorkspace()
    expect(tree.findNodeByPath(tree.fileTree, '/A/other/extra.md')).toBeTruthy()
    expect(read).toHaveBeenCalledTimes(4)
  })

  it('clears the old selection on close and suppresses a late root response', async () => {
    const pending = deferred<FileNode[]>()
    read.mockResolvedValueOnce([file('/A/open.md')]).mockReturnValueOnce(pending.promise)
    const { tree, workspace } = await stores()
    await tree.rootNodes()
    tree.selectNode(tree.fileTree[0])
    workspace.setCurrentWorkspace('/B')
    expect(tree.selectedNode).toBeNull()
    expect(tree.fileTree).toEqual([])
    workspace.closeCurrentWorkspace()
    pending.resolve([file('/B/late.md')])
    await pending.promise
    expect(tree.readyWorkspace).toBe('')
    expect(tree.fileTree).toEqual([])
    expect(tree.isLoading).toBe(false)
  })
})
