import { toast } from './toast'
import { workspaceRelativePath } from '../../../shared/file-location'

const mac = /Mac/i.test(navigator.userAgent)
export const revealLabel = mac ? '在访达中显示' : '在文件管理器中显示'
export const openFolderLabel = mac ? '在访达中打开' : '在文件管理器中打开'

export async function copyFilePath(path: string, root?: string) {
  const value = root === undefined ? path : workspaceRelativePath(path, root)
  if (!value) {
    toast.info(path ? '文件不在当前工作区内' : '请先打开文件')
    return
  }
  try {
    if (await window.$api.clipboardWriteText(value)) {
      toast.success(root === undefined ? '已复制完整路径' : '已复制相对路径', { duration: 1300 })
      return
    }
  }
  catch {}
  toast.error('无法复制路径，请重试')
}

export async function revealLocation(path: string, openFolder = false) {
  if (!path) {
    toast.info('请先打开文件')
    return
  }
  try {
    const ok = openFolder
      ? await window.$api.openWorkspaceFolder(path)
      : await window.$api.revealFileLocation(path)
    if (ok) return
  }
  catch {}
  toast.error('无法定位此项目，请检查它是否已移动或删除')
}
