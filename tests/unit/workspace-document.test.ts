import { createCloseGuard } from '../../src/main/close-guard'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { FileNode } from '../../src/renderer/src/types'

const { tree, wb, workspace, editor, store } = vi.hoisted(() => {
  const editor = {
    sessions: { save: vi.fn(), move: vi.fn(), remove: vi.fn() },
    refreshDocumentPath: vi.fn(),
    restoreDocument: vi.fn(() => false),
    value: '',
    readOnly: false,
    getValue() { return this.value },
    loadDocument(content: string, readOnly = false) {
      this.value = content
      this.readOnly = readOnly
    },
    focus: vi.fn(),
  }
  return {
    editor,
    store: { editor, currentFileType: 'markdown', currentFilePath: '' },
    wb: { docFingerprint: 'base', autosavePaused: false, docPath: '', dirty: false, saving: false },
    workspace: { currentWorkspaceId: 'A', setCurrentWorkspace: vi.fn(() => true), closeCurrentWorkspace: vi.fn() },
    tree: {
      deleteNode: vi.fn(), fileTree: [] as FileNode[], loadFileTree: vi.fn(), currentWorkspacePath: '/A', selectNode: vi.fn(),
      readFileContent: vi.fn(), updateFileContent: vi.fn(), findNodeByPath: vi.fn(),
      findPath: vi.fn(), loadChildren: vi.fn(),
    },
  }
})
vi.mock('@renderer/stores', () => ({ useStore: () => store, useWorkspaceStore: () => workspace }))
vi.mock('@renderer/stores/fileTree', () => ({ useFileTreeStore: () => tree }))
vi.mock('@renderer/stores/tabs', () => ({ useTabs: () => ({ opened: vi.fn(), move: vi.fn() }) }))
vi.mock('@renderer/stores/workbench', () => ({ useWorkbenchStore: () => wb }))

const file = (path: string): FileNode => ({ id: path, path, name: path.split('/').pop()!, type: 'file' })

function deferred<T>(): { resolve: (result: T) => void, promise: Promise<T> } {
  let resolve!: (result: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { resolve, promise }
}

const snapshot = (content: string) => ({ content, fingerprint: 'version-' + content })
const saved = (fingerprint: string) => ({ ok: true, path: '/A/current.md', fingerprint })
const conflict = { ok: false, conflict: true, diskContent: 'external', diskFingerprint: 'changed' }

describe('workspace document navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('useStorage', (_key: string, value: string[]) => ref(value))
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => null), setItem: vi.fn() })
    vi.stubGlobal('toast', { error: vi.fn(), success: vi.fn() })
    vi.stubGlobal('window', { $api: {
      openFile: vi.fn(), saveFileAs: vi.fn(),
      listRecovery: vi.fn().mockResolvedValue([]), readRecovery: vi.fn(), discardRecovery: vi.fn(),
      promptRecovery: vi.fn(), checkpointRecovery: vi.fn().mockResolvedValue(undefined),
      resolveSaveConflict: vi.fn(), saveConflictCopy: vi.fn() } })
    wb.docFingerprint = 'base'
    wb.autosavePaused = false
    tree.fileTree = []
    tree.loadChildren.mockReset()
    tree.readFileContent.mockReset()
    tree.updateFileContent.mockReset()
    wb.docPath = '/A/current.md'
    wb.dirty = false
    wb.saving = false
    store.currentFilePath = wb.docPath
    store.currentFileType = 'markdown'
    editor.value = 'current'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('requires permission to write a restored revision before leaving the file', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    wb.dirty = wb.autosavePaused = true
    window.confirm = vi.fn(() => false)
    expect(await doc.openNode(file('/A/other.md'))).toBe(false)
    expect(tree.updateFileContent).not.toHaveBeenCalled()
    expect(wb.docPath).toBe('/A/current.md')
    tree.updateFileContent.mockResolvedValue(saved('revision'))
    expect(await doc.flushSave(true)).toBe(true)
    expect(wb.autosavePaused).toBe(false)
    expect(window.confirm).toHaveBeenCalledTimes(1)
  })

  it('patches a background image against the latest disk fingerprint only', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    tree.readFileContent.mockResolvedValue(snapshot('external TOKEN'))
    tree.updateFileContent.mockResolvedValue(saved('after'))
    await useDocument().finishInactiveImage({ docPath: '/A/old.md', placeholder: 'TOKEN', replacement: '![](ok)' })
    expect(tree.updateFileContent).toHaveBeenCalledWith('/A/old.md', 'external ![](ok)', 'version-external TOKEN')
    expect(editor.value).toBe('current')
    expect(wb.docFingerprint).toBe('base')
  })

  it('flushes dirty edits before opening a standalone file without changing workspace', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    const save = deferred<ReturnType<typeof saved>>()
    tree.updateFileContent.mockReturnValueOnce(save.promise)
    wb.dirty = true
    vi.mocked(window.$api.openFile).mockResolvedValue({ canceled: false, filePath: '/B/new.md', ...snapshot('new') })
    const pending = doc.openFile()
    expect(window.$api.openFile).not.toHaveBeenCalled()
    save.resolve(saved('flushed'))
    expect(await pending).toBe(true)
    expect(wb).toMatchObject({ docPath: '/B/new.md', docFingerprint: 'version-new', dirty: false })
    expect(editor.value).toBe('new')
    expect(tree.readFileContent).not.toHaveBeenCalled()
    expect(tree.selectNode).toHaveBeenLastCalledWith(null)
    expect(workspace.setCurrentWorkspace).not.toHaveBeenCalled()
    expect(localStorage.setItem).not.toHaveBeenCalled()
  })

  it('leaves the original open on cancel or failed flush', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    vi.mocked(window.$api.openFile).mockResolvedValue({ canceled: true })
    expect(await doc.openFile()).toBe(false)
    wb.dirty = true
    tree.updateFileContent.mockResolvedValue(null)
    expect(await doc.openFile()).toBe(false)
    expect(window.$api.openFile).toHaveBeenCalledOnce()
    expect(wb.docPath).toBe('/A/current.md')
    expect(wb.dirty).toBe(true)
    expect(editor.value).toBe('current')
  })

  it.each([{ canceled: true }, { canceled: false, error: 'disk full' }] as const)('preserves unsaved edits on Save As failure or cancellation', async (result) => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    wb.dirty = true
    wb.autosavePaused = true
    vi.mocked(window.$api.saveFileAs).mockResolvedValue(result)
    expect(await useDocument().saveAs()).toBe(false)
    expect(wb).toMatchObject({ docPath: '/A/current.md', docFingerprint: 'base', dirty: true, autosavePaused: true })
    expect(tree.updateFileContent).not.toHaveBeenCalled()
    expect(editor.value).toBe('current')
  })

  it('adopts the copy and refreshes the tree without writing dirty edits to the source', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    const path = '/A/sub/copy.markdown'
    tree.loadFileTree.mockResolvedValueOnce(true)
    tree.findPath.mockResolvedValueOnce(file(path))
    wb.dirty = true
    vi.mocked(window.$api.saveFileAs).mockResolvedValue({ canceled: false, filePath: path, fingerprint: 'copy' })
    expect(await doc.saveAs()).toBe(true)
    expect(window.$api.saveFileAs).toHaveBeenCalledWith({ filePath: '/A/current.md', content: 'current', fingerprint: 'base' })
    expect(tree.updateFileContent).not.toHaveBeenCalled()
    expect(wb).toMatchObject({ docPath: path, docFingerprint: 'copy', dirty: false })
    expect(store.currentFilePath).toBe(path)
    expect(tree.selectNode).toHaveBeenCalledWith(file(path))
    expect(editor.refreshDocumentPath).toHaveBeenCalledOnce()
    expect(doc.recentFiles.value[0]).toBe(path)
    wb.dirty = true
    tree.updateFileContent.mockResolvedValue(saved('next'))
    await doc.flushSave()
    expect(tree.updateFileContent).toHaveBeenCalledWith(path, 'current', 'copy')
  })

  it('saves edits made during Save As against the new baseline', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    vi.mocked(window.$api.saveFileAs).mockImplementation(async () => {
      editor.value = 'newer'
      return { canceled: false as const, filePath: '/B/copy.md', fingerprint: 'copy' }
    })
    tree.updateFileContent.mockResolvedValue(saved('newer'))
    expect(await useDocument().saveAs()).toBe(true)
    expect(tree.updateFileContent).toHaveBeenCalledWith('/B/copy.md', 'newer', 'copy')
    expect(wb.docFingerprint).toBe('newer')
    expect(wb.dirty).toBe(false)
  })

  it('opens text read-only and enables editing on Save As Markdown', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    vi.mocked(window.$api.openFile).mockResolvedValue({ canceled: false, filePath: '/B/file.txt', ...snapshot('plain') })
    await doc.openFile()
    expect(editor.readOnly).toBe(true)
    vi.mocked(window.$api.saveFileAs).mockResolvedValue({ canceled: false, filePath: '/B/copy.md', fingerprint: 'copy' })
    await doc.saveAs()
    expect(editor.readOnly).toBe(false)
    expect(editor.value).toBe('plain')
    expect(store.currentFileType).toBe('markdown')
  })

  it('caches only after flushing and restores the matching document on return', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    wb.dirty = true
    tree.updateFileContent.mockResolvedValue(saved('version-current'))
    tree.readFileContent.mockResolvedValueOnce(snapshot('other')).mockResolvedValueOnce(snapshot('current'))
    await doc.openNode(file('/A/other.md'))
    expect(editor.sessions.save).toHaveBeenCalledWith('/A/current.md', 'version-current')
    editor.restoreDocument.mockImplementationOnce(() => { editor.value = 'restored'; return true })
    await doc.openNode(file('/A/current.md'))
    expect(editor.restoreDocument).toHaveBeenLastCalledWith('/A/current.md', 'version-current')
    expect(editor.value).toBe('restored')
    expect(wb.dirty).toBe(false)
    doc.pathChanged('/A', '/B')
    expect(editor.sessions.move).toHaveBeenCalledWith('/A', '/B')
    expect(wb.docPath).toBe('/B/current.md')
    tree.deleteNode.mockResolvedValue('/B')
    await doc.trashNode({ ...file('/B'), type: 'folder' })
    expect(editor.sessions.remove).toHaveBeenCalledWith('/B')
    expect(editor.sessions.save).not.toHaveBeenCalledWith('/B/current.md', 'version-current')
  })

  it.each(['/A/current.md', '/A', 'C:\\A'])('saves before moving the active file or parent %s to Trash', async (path) => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    if (path.startsWith('C:')) wb.docPath = path + '\\current.md'
    const node = file(path)
    if (!path.endsWith('.md')) node.type = 'folder'
    wb.dirty = true
    const save = deferred<ReturnType<typeof saved>>()
    tree.updateFileContent.mockReturnValue(save.promise)
    tree.deleteNode.mockResolvedValue(path)
    const pending = doc.trashNode(node)
    expect(tree.deleteNode).not.toHaveBeenCalled()
    save.resolve(saved('new'))
    expect(await pending).toBe(true)
    expect(tree.deleteNode).toHaveBeenCalledWith(node)
    expect(wb).toMatchObject({ dirty: false, docPath: '', docFingerprint: null })
    expect(store.currentFilePath).toBe('')
    expect(editor.value).toBe('')
    expect(editor.readOnly).toBe(true)
  })

  it('keeps the document on save or Trash failure and ignores similar path prefixes', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    wb.dirty = true
    tree.updateFileContent.mockResolvedValueOnce(null).mockResolvedValueOnce(saved('new'))
    expect(await doc.trashNode(file(wb.docPath))).toBe(false)
    expect(tree.deleteNode).not.toHaveBeenCalled()
    tree.deleteNode.mockResolvedValueOnce('').mockResolvedValueOnce('/A/cur')
    expect(await doc.trashNode(file(wb.docPath))).toBe(false)
    expect(await doc.trashNode(file('/A/cur'))).toBe(true)
    expect(wb.docPath).toBe('/A/current.md')
    expect(editor.value).toBe('current')
  })

  it.each(['restore', 'discard', 'later'] as const)('handles recovery choice %s before loading', async (choice) => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const api = window.$api
    const entry = { kind: 'draft' as const, id: 'id', createdAt: 42 }
    vi.mocked(api.listRecovery).mockResolvedValue([entry])
    vi.mocked(api.readRecovery).mockResolvedValue({ ...entry, baseline: 'old', content: 'unsaved' })
    vi.mocked(api.promptRecovery).mockResolvedValue(choice)
    tree.readFileContent.mockResolvedValue(snapshot('disk'))
    await useDocument().openNode(file('/A/recover.md'))
    expect(editor.value).toBe(choice === 'restore' ? 'unsaved' : 'disk')
    expect(wb.docFingerprint).toBe(choice === 'restore' ? 'old' : 'version-disk')
    expect(wb.dirty).toBe(choice === 'restore')
    expect(api.discardRecovery).toHaveBeenCalledTimes(Number(choice === 'discard'))
    expect(tree.updateFileContent).not.toHaveBeenCalled()
  })

  it('checkpoints edits while autosave is paused', async () => {
    vi.useFakeTimers()
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    wb.autosavePaused = true
    useDocument().markDirty()
    await vi.advanceTimersByTimeAsync(2100)
    expect(window.$api.checkpointRecovery).toHaveBeenCalledWith(wb.docPath, 'current', 'base')
    expect(tree.updateFileContent).not.toHaveBeenCalled()
  })

  it.each(['md', 'MARKDOWN', 'mdown', 'mkd', 'MkDn'])('loads and saves .%s as Markdown', async (ext) => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    const path = '/A/test.' + ext
    tree.readFileContent.mockResolvedValue(snapshot('original'))
    tree.updateFileContent.mockResolvedValue(saved('new'))
    await doc.openNode(file(path))
    expect(editor.readOnly).toBe(false)
    editor.value = 'edited'
    doc.markDirty()
    expect(wb.dirty).toBe(true)
    expect(await doc.flushSave()).toBe(true)
    expect(tree.updateFileContent).toHaveBeenCalledWith(path, 'edited', 'version-original')
    expect(wb.docFingerprint).toBe('new')
  })

  it.each(['notes.txt', 'md', 'notes.md.bak', '.md', 'data.json'])('opens %s read-only', async (name) => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    tree.readFileContent.mockResolvedValue(snapshot('original'))
    await doc.openNode(file('/A/' + name))
    expect(editor.readOnly).toBe(true)
    doc.markDirty()
    expect(wb.dirty).toBe(false)
    await doc.flushSave()
    expect(tree.updateFileContent).not.toHaveBeenCalled()
  })

  it.each([true, false])('waits for a pending dirty save before closing (success: %s)', async (ok) => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    const save = deferred<ReturnType<typeof saved> | null>()
    tree.updateFileContent.mockReturnValueOnce(save.promise)
    doc.markDirty()
    const close = vi.fn()
    const guard = createCloseGuard({
      requestSave: async (id) => { guard.acknowledge(id, { ok: await doc.flushSave() }) },
      onFailure: async () => 'cancel',
      close,
      cancel: vi.fn(),
    })
    const closing = guard.onClose({ preventDefault: vi.fn() })
    expect(tree.updateFileContent).toHaveBeenCalledOnce()
    expect(close).not.toHaveBeenCalled()
    save.resolve(ok ? saved('new') : null)
    await closing
    expect(wb.dirty).toBe(!ok)
    expect(close).toHaveBeenCalledTimes(Number(ok))
  })

  it('retries an overwrite only against the version explicitly confirmed', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    wb.dirty = true
    tree.updateFileContent.mockResolvedValueOnce(conflict).mockResolvedValueOnce(saved('new'))
    vi.mocked(window.$api.resolveSaveConflict).mockResolvedValue('overwrite')
    expect(await doc.flushSave()).toBe(true)
    expect(tree.updateFileContent.mock.calls).toEqual([
      [wb.docPath, 'current', 'base'], [wb.docPath, 'current', 'changed'],
    ])
    expect(wb.docFingerprint).toBe('new')
    expect(wb.dirty).toBe(false)
  })

  it('reloads the disk snapshot including empty files without saving local edits', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    wb.dirty = true
    tree.updateFileContent.mockResolvedValue({ ...conflict, diskContent: '' })
    vi.mocked(window.$api.resolveSaveConflict).mockResolvedValue('reload')
    expect(await useDocument().flushSave()).toBe(true)
    expect(tree.updateFileContent).toHaveBeenCalledOnce()
    expect(editor.value).toBe('')
    expect(wb.docFingerprint).toBe('changed')
    expect(wb.dirty).toBe(false)
  })

  it('continues editing a saved copy with its own baseline', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    wb.dirty = true
    const copy = '/A/copy.md'
    tree.updateFileContent.mockResolvedValueOnce(conflict).mockResolvedValueOnce(saved('edited'))
    vi.mocked(window.$api.resolveSaveConflict).mockResolvedValue('copy')
    vi.mocked(window.$api.saveConflictCopy).mockResolvedValue({ ok: true, path: copy, fingerprint: 'copy' })
    expect(await doc.flushSave()).toBe(true)
    expect(window.$api.saveConflictCopy).toHaveBeenCalledWith('/A/current.md', 'current')
    expect(wb.docPath).toBe(copy)
    expect(store.currentFilePath).toBe(copy)
    expect(wb.dirty).toBe(false)
    editor.value = 'more'
    doc.markDirty()
    await doc.flushSave()
    expect(tree.updateFileContent).toHaveBeenLastCalledWith(copy, 'more', 'copy')
  })

  it('pauses autosave on cancel, retaining both the baseline and dirty edits', async () => {
    vi.useFakeTimers()
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    tree.updateFileContent.mockResolvedValue(conflict)
    vi.mocked(window.$api.resolveSaveConflict).mockResolvedValue('cancel')
    doc.markDirty()
    await vi.advanceTimersByTimeAsync(650)
    doc.markDirty()
    await vi.advanceTimersByTimeAsync(650)
    expect(tree.updateFileContent).toHaveBeenCalledOnce()
    expect(editor.value).toBe('current')
    expect(wb.docFingerprint).toBe('base')
    expect(wb.dirty).toBe(true)
    expect(await doc.flushSave(true)).toBe(false)
    expect(tree.updateFileContent).toHaveBeenCalledTimes(2)
  })

  it('keeps newer edits made while the conflict dialog is pending', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    wb.dirty = true
    tree.updateFileContent.mockResolvedValue(conflict)
    vi.mocked(window.$api.resolveSaveConflict).mockImplementation(async () => {
      editor.value = 'newer edit'
      return 'reload' as const
    })
    expect(await doc.flushSave()).toBe(false)
    expect(editor.value).toBe('newer edit')
    expect(wb.dirty).toBe(true)
    expect(wb.autosavePaused).toBe(true)
  })

  it('retains the original path and unsaved text when a conflict copy fails', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    wb.dirty = true
    tree.updateFileContent.mockResolvedValue(conflict)
    vi.mocked(window.$api.resolveSaveConflict).mockResolvedValue('copy')
    vi.mocked(window.$api.saveConflictCopy).mockRejectedValue(new Error('disk full'))
    expect(await useDocument().flushSave()).toBe(false)
    expect(wb.docPath).toBe('/A/current.md')
    expect(wb.dirty).toBe(true)
    expect(editor.value).toBe('current')
    expect(wb.docFingerprint).toBe('base')
  })

  it('never lets a late file read replace a later click', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    const slow = deferred<ReturnType<typeof snapshot>>()
    tree.readFileContent.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(snapshot('fast'))
    const previous = doc.openNode(file('/A/slow.md'))
    await doc.openNode(file('/A/fast.md'))
    slow.resolve(snapshot('slow'))
    await previous
    expect(wb.docPath).toBe('/A/fast.md')
    expect(editor.value).toBe('fast')
  })

  it('saves edits typed during an in-flight save before switching to the last selected workspace', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    const save = deferred<ReturnType<typeof saved> | null>()
    tree.updateFileContent.mockReturnValueOnce(save.promise).mockResolvedValueOnce(saved('second'))
    wb.dirty = true
    const first = doc.changeWorkspace('B')
    editor.value = 'updated while saving'
    const second = doc.changeWorkspace('C')
    save.resolve(saved('first'))
    expect(await Promise.all([first, second])).toEqual([false, true])
    expect(tree.updateFileContent.mock.calls).toEqual([
      ['/A/current.md', 'current', 'base'],
      ['/A/current.md', 'updated while saving', 'first'],
    ])
    expect(workspace.setCurrentWorkspace.mock.calls).toEqual([['C']])
    expect(wb.dirty).toBe(false)
  })

  it('cancels a pending switch when the current workspace is reselected during a save', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    const save = deferred<ReturnType<typeof saved> | null>()
    tree.updateFileContent.mockReturnValueOnce(save.promise)
    wb.dirty = true
    const pending = doc.changeWorkspace('B')
    expect(await doc.changeWorkspace('A')).toBe(true)
    save.resolve(saved('first'))
    expect(await pending).toBe(false)
    expect(workspace.setCurrentWorkspace).not.toHaveBeenCalled()
    expect(wb.dirty).toBe(false)
  })

  it('retains the edited document when writing fails during a switch or close', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    tree.updateFileContent.mockResolvedValue(null)
    wb.dirty = true
    expect(await doc.changeWorkspace('B')).toBe(false)
    expect(await doc.changeWorkspace(null)).toBe(false)
    expect(workspace.setCurrentWorkspace).not.toHaveBeenCalled()
    expect(workspace.closeCurrentWorkspace).not.toHaveBeenCalled()
    expect(wb.docPath).toBe('/A/current.md')
    expect(wb.dirty).toBe(true)
    expect(toast.error).toHaveBeenCalledWith('无法保存当前文件，已取消切换工作区')
  })

  it('reports only the latest failed switch when requests overlap', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    const save = deferred<ReturnType<typeof saved> | null>()
    tree.updateFileContent.mockReturnValue(save.promise)
    wb.dirty = true
    const first = doc.changeWorkspace('B')
    const latest = doc.changeWorkspace('C')
    save.resolve(null)

    expect(await Promise.all([first, latest])).toEqual([false, false])
    expect(workspace.setCurrentWorkspace).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledTimes(1)
  })

  it('loads the first nested markdown file by directory level in parallel', async () => {
    const { useDocument } = await import('../../src/renderer/src/composables/useDocument')
    const doc = useDocument()
    const first = deferred<FileNode[]>()
    const second = deferred<FileNode[]>()
    tree.fileTree = [
      { id: '/A/first', path: '/A/first', name: 'first', type: 'folder' },
      { id: '/A/second', path: '/A/second', name: 'second', type: 'folder' },
    ]
    tree.loadChildren
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    tree.readFileContent.mockResolvedValue(snapshot('nested'))

    const opening = doc.openInitial()
    await Promise.resolve()
    expect(tree.loadChildren.mock.calls.map(([node]) => node.path)).toEqual(['/A/first', '/A/second'])

    first.resolve([file('/A/first/deep.md')])
    second.resolve([file('/A/second/other.md')])
    await opening
    expect(wb.docPath).toBe('/A/first/deep.md')
    expect(editor.value).toBe('nested')
  })
})
