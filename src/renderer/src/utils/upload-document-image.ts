import { resolveDocumentLink } from '@renderer/editor/document-links'
import { isSameOrDescendant } from '../../../shared/file-types'
import fileApi from './image-transfer'

export async function uploadDocumentImage(src: string, doc: string, workspace: string, host: string, folders?: string[]) {
  const root = workspace && isSameOrDescendant(doc, workspace) ? workspace : doc.slice(0, Math.max(doc.lastIndexOf('/'), doc.lastIndexOf('\\')) + 1)
  const file = resolveDocumentLink(src, doc, root)?.path
  if (!file || folders && !folders.some(dir => isSameOrDescendant(file, dir)))
    throw new Error('图片不在所选目录中')
  const data = await window.$api.readImageAsBase64(file)
  const blob = await (await fetch(data)).blob()
  if (localStorage.getItem('imgHost') !== host) throw new Error('图床已切换')
  return fileApi.fileUpload(data.slice(data.indexOf(',') + 1), new File([blob], file.split(/[\\/]/).pop()!, { type: blob.type }))
}
