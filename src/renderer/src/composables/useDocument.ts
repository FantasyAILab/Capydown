/**
 * 当前文档的打开 / 保存。
 *
 * - 打开文件只把内容载入编辑器，不写盘（文件保持逐字节不变）
 * - 只有用户编辑后才自动保存；切换文件、关闭工作区前会先把未保存的内容写回原文件
 */
import type { DocumentSnapshot } from '../../../shared/document-version'
import type { MarkdownEditor } from '@renderer/editor'
import type { FileNode } from '@renderer/types'
import { useStore, useWorkspaceStore } from '@renderer/stores'
import { useTabs } from '@renderer/stores/tabs'
import { useFileTreeStore } from '@renderer/stores/fileTree'
import { useWorkbenchStore } from '@renderer/stores/workbench'
import { fileTypeOf, isSameOrDescendant, isWritableDocument } from '../../../shared/file-types'
import { finishImage, type ImageJob, placeholderChange } from '../editor/image-queue'
import { movedImageChanges } from '../editor/image-links'
import emitter from '../utils/event'

let imageRevision = 0
let navigation = 0
let pendingWorkspaceChange: number | undefined
let saving: Promise<boolean> | undefined
const SAVE_DELAY = 600
let checkpointTimer: ReturnType<typeof setTimeout> | undefined
let saveTimer: ReturnType<typeof setTimeout> | undefined

/** 每载入一次文件 +1，供界面刷新预览 / 大纲 / 字数 */
export const loadedTick = ref(0)

export { fileTypeOf, type OpenFileType } from '../../../shared/file-types'

const recentFiles = useStorage<string[]>('lb-recent-files', [])

export function useDocument() {
  const store = useStore()
  const fileTree = useFileTreeStore()
  const tabs = useTabs()
  const wb = useWorkbenchStore()
  const workspace = useWorkspaceStore()

  const editor = () => store.editor as unknown as MarkdownEditor | null

  async function discardCheckpoint(path: string) {
    const [latest] = await window.$api.listRecovery(path)
    if (latest?.kind === 'draft') await window.$api.discardRecovery(path, latest.id)
  }

  async function checkRecovery(path: string, diskContent: string) {
    try {
      const [latest] = await window.$api.listRecovery(path)
      if (latest?.kind !== 'draft') return
      const draft = await window.$api.readRecovery(path, latest.id)
      const choice = draft.content === diskContent ? 'discard' : await window.$api.promptRecovery(path)
      if (choice === 'restore') return draft
      if (choice === 'discard') await window.$api.discardRecovery(path, latest.id)
    }
    catch (error) {
      console.warn('Cannot check recovery draft', error)
    }
    return undefined
  }

  async function writeDirtyDocument() {
    const ed = editor()
    let path = wb.docPath
    if (!ed || !path || !wb.docFingerprint || store.currentFileType !== 'markdown')
      return false
    const active = () => wb.docPath === path && editor() === ed
    let expected: string | null = wb.docFingerprint
    while (wb.dirty && active()) {
      const content = ed.getValue()
      let result = await fileTree.updateFileContent(path, content, expected)
      if (!result || !active()) return false
      if (!result.ok) {
        clearTimeout(saveTimer)
        wb.autosavePaused = true
        const choice = await window.$api.resolveSaveConflict(path, result.diskFingerprint === null)
        if (!active()) return false
        if (choice === 'overwrite') {
          // Confirm only the observed version. A second external edit must prompt again.
          expected = result.diskFingerprint
          continue
        }
        if (choice === 'reload' && result.diskContent !== null && ed.getValue() === content) {
          void discardCheckpoint(path).catch(console.warn)
          ed.loadDocument(result.diskContent)
          wb.docFingerprint = result.diskFingerprint
          wb.autosavePaused = false
          wb.dirty = false
          loadedTick.value++
          toast.success('已从磁盘重新加载')
          return true
        }
        if (choice !== 'copy') {
          toast.error('自动保存已暂停，请手动保存以解决冲突')
          return false
        }
        result = await window.$api.saveConflictCopy(path, content)
        if (!active()) return false
        void discardCheckpoint(path).catch(console.warn)
        path = result.path
        wb.docPath = path
        store.currentFilePath = path
        remember(path)
        toast.success(`已另存副本：${path}`)
        void revealFile(path)
      }
      expected = result.fingerprint
      wb.docFingerprint = expected
      wb.autosavePaused = false
      if (ed.getValue() === content) wb.dirty = false
    }
    return !wb.dirty
  }

  function fileNode(path: string): FileNode {
    return { id: path, path, name: path.split(/[\\/]/).pop()!, type: 'file' }
  }

  function inWorkspace(path: string) {
    const root = fileTree.currentWorkspacePath
    return !!root && isSameOrDescendant(path, root.replace(/[\\/]$/, ''))
  }

  async function revealFile(path: string) {
    if (!inWorkspace(path)) {
      if (wb.docPath === path) fileTree.selectNode(null)
      return
    }
    try {
      if (!await fileTree.loadFileTree()) return
      const node = await fileTree.findPath(path)
      if (node && wb.docPath === path) fileTree.selectNode(node)
    }
    catch {
      toast.error('请刷新文件树')
    }
  }

  function flushSave(explicit = false): Promise<boolean> {
    clearTimeout(saveTimer)
    if (saving)
      return saving
    if (!wb.dirty)
      return Promise.resolve(true)
    if (wb.autosavePaused && !explicit && !window.confirm('自动保存已暂停。要将编辑器中的内容保存到文件后继续吗？取消将留在当前文档。'))
      return Promise.resolve(false)
    clearTimeout(checkpointTimer)
    checkpointTimer = undefined
    wb.saving = true
    saving = writeDirtyDocument().catch((error) => {
      toast.error(`保存文件失败：${error}`)
      return false
    }).finally(() => {
      wb.saving = false
      saving = undefined
    })
    return saving
  }

  function markDirty() {
    if (!wb.docPath || store.currentFileType !== 'markdown')
      return
    wb.dirty = true
    // Throttle independently of debounced autosave, including during continuous typing.
    if (!checkpointTimer) {
      checkpointTimer = setTimeout(() => {
        checkpointTimer = undefined
        const ed = editor()
        if (ed && wb.dirty && !wb.saving && wb.docFingerprint)
          void window.$api.checkpointRecovery(wb.docPath, ed.getValue(), wb.docFingerprint).catch(console.warn)
      }, 2000)
    }
    clearTimeout(saveTimer)
    if (!wb.autosavePaused) saveTimer = setTimeout(flushSave, SAVE_DELAY)
  }

  function remember(path: string) {
    tabs.opened(path)
    recentFiles.value = [path, ...recentFiles.value.filter(p => p !== path)].slice(0, 30)
    const ws = fileTree.currentWorkspacePath
    if (inWorkspace(path))
      localStorage.setItem(`lb-last-file:${ws}`, path)
  }

  function cacheCurrent() {
    if (wb.docPath && wb.docFingerprint && !wb.dirty)
      editor()?.sessions.save(wb.docPath, wb.docFingerprint)
  }

  async function finishInactiveImage(job: ImageJob) {
    const { docPath: path } = job
    const snapshot = await fileTree.readFileContent(path)
    const view = editor()?.view
    if (wb.docPath === path && view) return finishImage(view, job)
    const change = placeholderChange(snapshot.content, job)
    if (!change) return
    const content = snapshot.content.slice(0, change.from) + change.insert + snapshot.content.slice(change.to)
    const saved = await fileTree.updateFileContent(path, content, snapshot.fingerprint)
    if (!saved?.ok) throw new Error('无法更新原文档中的图片：' + path)
    imageRevision++
    editor()?.sessions.remove(path)
    // The user may have reopened this file during the version-checked write.
    if (wb.docPath === path && editor()?.view) {
      if (wb.docFingerprint === snapshot.fingerprint) wb.docFingerprint = saved.fingerprint
      finishImage(editor()!.view, job)
    }
  }

  async function loadNode(node: FileNode, request: number, opened?: DocumentSnapshot): Promise<boolean> {
    const revision = imageRevision
    const ed = editor()
    if (!ed || node.type !== 'file' || request !== navigation)
      return false
    const type = fileTypeOf(node.name)
    fileTree.selectNode(node)
    try {
      const snapshot = opened ?? (type === 'markdown' || type === 'other' ? await fileTree.readFileContent(node.path) : null)
      if (request !== navigation || ed !== editor())
        return false
      const draft = type === 'markdown' && snapshot ? await checkRecovery(node.path, snapshot.content) : undefined
      if (request !== navigation || ed !== editor()) return false
      if (wb.dirty && !await flushSave()) {
        if (request === navigation)
          fileTree.selectNode(fileTree.findNodeByPath(fileTree.fileTree, wb.docPath))
        return false
      }
      if (request !== navigation || ed !== editor())
        return false
      if (revision !== imageRevision && snapshot?.content.includes('capydown-uploading://'))
        return loadNode(node, request)
      cacheCurrent()
      store.currentFileType = type
      store.currentFilePath = node.path
      wb.docPath = node.path
      wb.docFingerprint = draft?.baseline ?? snapshot?.fingerprint ?? null
      wb.autosavePaused = !!draft
      if (draft) ed.sessions.remove(node.path)
      if (!snapshot || draft || !ed.restoreDocument(node.path, snapshot.fingerprint))
        ed.loadDocument(draft?.content ?? snapshot?.content ?? '', !isWritableDocument(node.path))
      wb.dirty = !!draft
      if (type === 'markdown')
        remember(node.path)
      loadedTick.value++
      if (type === 'markdown' || type === 'other')
        ed.focus()
      return true
    }
    catch {
      if (request === navigation) {
        fileTree.selectNode(fileTree.findNodeByPath(fileTree.fileTree, wb.docPath))
        ed.sessions.remove(node.path)
        toast.error(`无法读取文件：${node.name}`)
      }
      return false
    }
  }

  async function openFile() {
    const request = ++navigation
    if (!await flushSave() || request !== navigation) return false
    try {
      const result = await window.$api.openFile()
      if (request !== navigation || result.canceled) return false
      if ('error' in result) {
        toast.error(`打开文件失败：${result.error}`)
        return false
      }
      const path = result.filePath
      if (path === wb.docPath && wb.dirty) return false
      if (!await loadNode(fileNode(path), request, result)) return false
      await revealFile(path)
      return true
    }
    catch (error) {
      toast.error(`打开文件失败：${error}`)
      return false
    }
  }

  async function saveAs() {
    const ed = editor()
    const original = wb.docPath
    if (!ed || !original || !['markdown', 'other'].includes(store.currentFileType)) {
      toast.error('请先打开 Markdown 或文本文件')
      return false
    }
    if (saving) await saving
    if (wb.docPath !== original || editor() !== ed || saving) return false
    const content = ed.getValue()
    const tick = loadedTick.value
    clearTimeout(saveTimer)
    wb.saving = true
    saving = window.$api.saveFileAs({ filePath: original, content, fingerprint: wb.docFingerprint })
      .then(async (result) => {
        if (result.canceled) return false
        if ('error' in result) {
          toast.error(`另存为失败：${result.error}`)
          return false
        }
        if (wb.docPath !== original || editor() !== ed || loadedTick.value !== tick) return false
        const path = result.filePath
        if (original !== path) {
          cacheCurrent()
          if (wb.dirty) void discardCheckpoint(original).catch(console.warn)
        }
        ed.sessions.remove(path)
        wb.docPath = path
        store.currentFilePath = path
        wb.docFingerprint = result.fingerprint
        wb.autosavePaused = false
        wb.dirty = ed.getValue() !== content
        if (store.currentFileType === 'other') {
          store.currentFileType = 'markdown'
          ed.loadDocument(content)
        }
        else if (original !== path) {
          // Rebuild relative image widgets against the new directory without losing undo.
          ed.refreshDocumentPath()
        }
        remember(path)
        loadedTick.value++
        await revealFile(path)
        return !wb.dirty || writeDirtyDocument()
      }).catch((error) => {
        toast.error(`另存为失败：${error}`)
        return false
      }).finally(() => {
        wb.saving = false
        saving = undefined
        if (wb.docPath === original && wb.dirty && !wb.autosavePaused) markDirty()
      })
    return saving
  }

  async function openNode(node: FileNode): Promise<boolean> {
    if (node.type !== 'file')
      return false
    const request = ++navigation
    if (node.path === wb.docPath) {
      fileTree.selectNode(node)
      return true
    }
    return loadNode(node, request)
  }

  async function openPath(path: string, revealFolder = false) {
    const request = ++navigation
    if (path && path === wb.docPath) {
      fileTree.selectNode(fileTree.findNodeByPath(fileTree.fileTree, path))
      return true
    }
    if (revealFolder && path === fileTree.currentWorkspacePath) {
      wb.sidebarTab = 'files'
      wb.sidebarOpen = true
      return true
    }
    const node = await fileTree.findPath(path)
    if (request !== navigation)
      return false
    if (revealFolder && node?.type === 'folder') {
      wb.sidebarTab = 'files'
      wb.sidebarOpen = true
      fileTree.selectNode(node)
      emitter.emit('reveal-folder', node.id)
      await fileTree.loadChildren(node)
      return true
    }
    return node ? loadNode(node, request) : false
  }

  async function openInitial() {
    const request = ++navigation
    const last = localStorage.getItem(`lb-last-file:${fileTree.currentWorkspacePath}`)
    const lastNode = last && await fileTree.findPath(last)
    if (lastNode && await loadNode(lastNode, request))
      return
    // 优先打开根目录下的文章，没有文章时按层级并行查找，避免深目录逐个等待。
    let level = [...fileTree.fileTree]
    while (request === navigation) {
      const first = level.find(n => n.type === 'file' && fileTypeOf(n.name) === 'markdown')
      if (first) {
        await loadNode(first, request)
        return
      }
      const folders = level.filter(n => n.type === 'folder')
      if (!folders.length)
        return
      const nextLevel: FileNode[] = []
      for (let offset = 0; offset < folders.length && request === navigation;) {
        const batch = folders.slice(offset, offset + 8)
        offset += batch.length
        const levels = await Promise.all(batch.map(folder => fileTree.loadChildren(folder, false)))
        for (const children of levels) {
          const first = children.find(n => n.type === 'file' && fileTypeOf(n.name) === 'markdown')
          if (first) {
            await loadNode(first, request)
            return
          }
          nextLevel.push(...children)
        }
      }
      level = nextLevel
    }
  }

  async function changeWorkspace(id: string | null) {
    if (id === workspace.currentWorkspaceId) {
      // 保存期间重新选择原工作区，取消之前尚未生效的切换。
      if (navigation === pendingWorkspaceChange)
        ++navigation
      return true
    }
    const request = ++navigation
    pendingWorkspaceChange = request
    try {
      if (wb.dirty && !await flushSave()) {
        if (request === navigation)
          toast.error('无法保存当前文件，已取消切换工作区')
        return false
      }
      if (request !== navigation) return false
      if (id)
        return !!workspace.setCurrentWorkspace(id)
      workspace.closeCurrentWorkspace()
      return true
    }
    finally {
      if (pendingWorkspaceChange === request)
        pendingWorkspaceChange = undefined
    }
  }

  function resetDocument(keepSession = true) {
    if (keepSession) cacheCurrent()
    ++navigation
    clearTimeout(saveTimer)
    wb.dirty = false
    wb.docPath = ''
    wb.docFingerprint = null
    wb.autosavePaused = false
    store.currentFilePath = ''
    store.currentFileType = 'markdown'
    editor()?.loadDocument('', true)
    loadedTick.value++
  }

  /** 文件被重命名 / 移动后，更新当前文档路径 */
  function pathChanged(oldPath: string, newPath: string) {
    editor()?.sessions.move(oldPath, newPath)
    tabs.move(oldPath, newPath)
    const migrate = (path: string) => isSameOrDescendant(path, oldPath)
      ? newPath + path.slice(oldPath.length) : path
    recentFiles.value = [...new Set(recentFiles.value.map(migrate))]
    if (!isSameOrDescendant(wb.docPath, oldPath)) return
    const next = migrate(wb.docPath)
    if (fileTypeOf(next) !== fileTypeOf(wb.docPath)) {
      resetDocument(false)
      void openNode(fileNode(next))
      return
    }
    wb.docPath = next
    store.currentFilePath = next
    if (isWritableDocument(next)) {
      remember(next)
      editor()?.refreshDocumentPath()
    }
  }

  async function documentMoved(original: string, target: string) {
    pathChanged(original, target)
    if (!isWritableDocument(target)) return
    try {
      const snapshot = wb.docPath === target ? null : await fileTree.readFileContent(target)
      const view = wb.docPath === target ? editor()?.view : undefined
      const source = view?.state.doc.toString() ?? snapshot?.content
      if (source == null) return
      const changes = movedImageChanges(source, original, target)
      if (!changes.length || !window.confirm('是否更新相对图片路径？图片将保留在原目录。')) return
      if (view) {
        view.dispatch({ changes })
        await flushSave()
      }
      else if (snapshot) {
        let content = source
        for (const { from, to, insert } of changes.reverse())
          content = content.slice(0, from) + insert + content.slice(to)
        const saved = await fileTree.updateFileContent(target, content, snapshot.fingerprint)
        if (!saved?.ok) throw new Error('文件已更改或无法保存')
        editor()?.sessions.remove(target)
      }
    }
    catch (error) {
      toast.error('文档已移动，图片路径更新失败：' + error)
    }
  }

  async function trashNode(node: FileNode) {
    const affected = (path: string) => isSameOrDescendant(path, node.path)
    if (affected(wb.docPath) && !await flushSave()) return false
    if (!await fileTree.deleteNode(node)) return false
    editor()?.sessions.remove(node.path)
    tabs.move(node.path)
    recentFiles.value = recentFiles.value.filter(path => !affected(path))
    const key = `lb-last-file:${fileTree.currentWorkspacePath}`
    if (affected(localStorage.getItem(key) ?? '')) localStorage.removeItem(key)
    if (affected(wb.docPath)) resetDocument(false)
    return true
  }

  return { openFile, saveAs, fileNode, flushSave, markDirty, openNode, openPath, openInitial, changeWorkspace, resetDocument, finishInactiveImage, pathChanged, documentMoved, trashNode, recentFiles }
}
