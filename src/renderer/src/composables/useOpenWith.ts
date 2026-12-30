/**
 * 「用 Capydown 打开」的渲染进程部分：主进程交来一个 Markdown 文件路径后，
 * 文件在当前工作区内就直接打开；否则把它所在的文件夹作为工作区打开（Typora 式）。
 * 只读取文件，不会写入。
 */
import { nextTick } from 'vue'
import { toast } from 'vue-sonner'
import { useDocument } from '@renderer/composables/useDocument'
import { useStore, useWorkspaceStore } from '@renderer/stores'
import { useFileTreeStore } from '@renderer/stores/fileTree'
import { useWorkbenchStore } from '@renderer/stores/workbench'

export function useOpenWith() {
  const store = useStore()
  const workspace = useWorkspaceStore()
  const fileTree = useFileTreeStore()
  const wb = useWorkbenchStore()
  const doc = useDocument()

  let queue = Promise.resolve()

  async function open(file: string): Promise<boolean> {
    const previous = workspace.currentWorkspaceId
    const target = await window.$api.resolveOpenTarget(file, workspace.currentWorkspace?.path ?? null)
    if (workspace.currentWorkspaceId !== previous) return false
    if (!target) {
      toast.error(`无法打开：${file}`)
      return false
    }
    if (target.switchWorkspace) {
      // 先把当前文档未保存的修改写回，再切换工作区；新工作区载入后优先打开这个文件
      const ws = await workspace.findOrAddWorkspace(target.workspace)
      if (!ws || workspace.currentWorkspaceId !== previous) return false
      localStorage.setItem(`lb-last-file:${target.workspace}`, target.file)
      if (!await doc.changeWorkspace(ws.id)) return false
    }
    await fileTree.rootNodes()
    await nextTick()
    if (fileTree.currentWorkspacePath !== target.workspace || !store.editor)
      return false
    if (wb.docPath === target.file) return true
    const opened = await doc.openPath(target.file)
    if (!opened && fileTree.currentWorkspacePath === target.workspace)
      toast.error(`未能打开 ${target.file.split(/[\\/]/).pop()}`)
    return opened
  }

  async function importMarkdownContent() {
    try {
      const result = await window.$api.importPost()
      if (result.canceled) return
      if ('error' in result) {
        toast.error(`导入失败：${result.error}`)
        return
      }
      if (await open(result.filePath))
        toast.success('文档导入成功')
    }
    catch (error) {
      toast.error(`导入失败：${error}`)
    }
  }

  /** 依次处理，避免同时打开多个文件时互相打断 */
  function openExternalFile(file: string): Promise<void> {
    queue = queue.then(async () => { await open(file) }).catch((e) => {
      console.error('[open-with]', e)
    })
    return queue
  }

  async function takePending(): Promise<void> {
    const files: string[] = await window.$api.takePendingOpenFiles?.() ?? []
    for (const f of files)
      openExternalFile(f)
  }

  return { openExternalFile, takePending, importMarkdownContent }
}
