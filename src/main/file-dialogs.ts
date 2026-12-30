import type { OpenDialogOptions, OpenDialogReturnValue, SaveDialogOptions, SaveDialogReturnValue } from 'electron'
import { extname, parse, join } from 'node:path'
import type { OpenFileResult, SaveAsRequest, SaveAsResult } from '../shared/document-version'
import { isMarkdownFile, MARKDOWN_EXTENSIONS } from '../shared/file-types'
import { atomicWrite } from './atomic-write'
import { fingerprint, readDocument, saveDocument } from './document-version'

export async function openFileDialog(
  choose: (options: OpenDialogOptions) => Promise<OpenDialogReturnValue>,
): Promise<OpenFileResult> {
  try {
    const { canceled, filePaths } = await choose({
      title: '打开文件',
      properties: ['openFile'],
      filters: [{ name: 'Markdown 和文本', extensions: [...MARKDOWN_EXTENSIONS, 'txt'] }],
    })
    const filePath = filePaths[0]
    if (canceled || !filePath) return { canceled: true }
    if (!isMarkdownFile(filePath) && extname(filePath).toLowerCase() !== '.txt')
      return { canceled: false, error: '请选择 Markdown 或纯文本文件' }
    return { canceled: false, filePath, ...await readDocument(filePath) }
  }
  catch (error) {
    return { canceled: false, error: String(error) }
  }
}

function defaultPath({ filePath, content }: SaveAsRequest) {
  if (isMarkdownFile(filePath)) return filePath
  const { dir, name } = parse(filePath)
  const heading = content.match(/^#\s+(.+)$/m)?.[1].trim().replace(/[\\/:*?"<>|]/g, '-').slice(0, 80)
  return join(dir, `${name || heading || '未命名'}.md`)
}

export async function saveAsDialog(
  request: SaveAsRequest,
  choose: (options: SaveDialogOptions) => Promise<SaveDialogReturnValue>,
): Promise<SaveAsResult> {
  try {
    const { canceled, filePath: chosen } = await choose({
      title: '另存为',
      defaultPath: defaultPath(request),
      filters: [{ name: 'Markdown', extensions: [...MARKDOWN_EXTENSIONS] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    })
    if (canceled || !chosen) return { canceled: true }
    const filePath = extname(chosen) ? chosen : chosen + '.md'
    if (!isMarkdownFile(filePath)) return { canceled: false, error: '请使用 Markdown 文件扩展名' }
    if (filePath === request.filePath) {
      const result = await saveDocument(filePath, request.content, request.fingerprint)
      if (!result.ok) return { canceled: false, error: '原文件已更改，请重新选择文件名或手动保存以解决冲突' }
    }
    else {
      // If we supplied the suffix, the dialog never confirmed replacing the final path.
      await atomicWrite(filePath, request.content, chosen !== filePath)
    }
    return { canceled: false, filePath, fingerprint: fingerprint(request.content) }
  }
  catch (error) {
    return { canceled: false, error: String(error) }
  }
}
