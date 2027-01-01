import { localImageError, wechatImageError } from '../../../shared/image-asset'

export function imageError(file: File) {
  const host = localStorage.getItem('imgHost')
  return !host || host === 'default' ? localImageError(file) : wechatImageError(file)
}

async function fileUpload(content: string, file: File) {
  const host = localStorage.getItem('imgHost')
  const uploader = await import('./file')
  if (!host || host === 'default' || host !== localStorage.getItem('imgHost'))
    throw new Error('图床已切换，请重新上传')
  return uploader.fileUpload(content, file)
}

export default { fileUpload }
