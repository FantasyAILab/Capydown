import { fileStem } from './file-types'

export const ASSET_DIR = 'assets'

export function assetDirectory(docPath: string, rule = './assets'): string {
  const stem = fileStem(docPath).replace(/[^\p{L}\p{N}._ -]/gu, '-').replace(/^[. ]+|[. ]+$/g, '') || 'document'
  const dir = (rule.trim() || ASSET_DIR).replace(/\\/g, '/').replace(/^\.\//, '')
    .replaceAll('${filename}', stem)
  if (dir.split('/').some(part => !part || /[. ]$|^ |[<>:"|?*%#\x00-\x1F]|\$\{/.test(part)))
    throw new Error('请使用文档下的相对图片目录，不能包含 .. 或特殊字符')
  return dir
}

const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'image/avif': 'avif',
}

interface ImageFile {
  name: string
  size: number
  type?: string
}

function validate(file: ImageFile, local: boolean): string | undefined {
  const label = local ? '本地图片' : '微信公众号及图床上传'
  const formats = local ? 'PNG/JPEG/GIF/WebP/SVG/BMP/AVIF' : 'PNG/JPEG/GIF'
  const limit = local ? 50 : 10
  const ext = file.name.match(/\.([a-z]+)$/i)?.[1].toLowerCase().replace(/^jpeg$/, 'jpg')
  const mime = file.type?.toLowerCase().replace(/^image\/(?:pjpeg|jpg)$/, 'image/jpeg').replace('image/x-ms-bmp', 'image/bmp')
  if (!ext || !(local ? Object.values(MIME_EXT) : ['png', 'jpg', 'gif']).includes(ext)
    || (mime && mime !== 'application/octet-stream' && MIME_EXT[mime] !== ext))
    return label + '仅支持 ' + formats + '，请检查文件类型和扩展名'
  if (file.size > limit * 1024 * 1024)
    return label + '大小不能超过 ' + limit + ' MB'
  return undefined
}

export const localImageError = (file: ImageFile) => validate(file, true)
export const wechatImageError = (file: ImageFile) => validate(file, false)

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * 生成安全的文件名：
 * - 截图 / 剪贴板图片（浏览器给的名字是 image.png）→ image-20261101-153012.png
 * - 普通文件保留原名，空白换成 -，去掉路径分隔符、控制字符和 Markdown / URL 里有歧义的字符
 */
export function assetFileName(original: string, mime: string, now: Date = new Date()): string {
  const base = (original || '').split(/[\\/]/).pop() || ''
  const dot = base.lastIndexOf('.')
  let stem = dot > 0 ? base.slice(0, dot) : base
  let ext = (dot > 0 ? base.slice(dot + 1) : '').toLowerCase()
  if (!/^[a-z0-9]{1,5}$/.test(ext))
    ext = MIME_EXT[mime] || 'png'
  stem = stem
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x1F<>:"|?*%#()[\]]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^\.+/, '')
    .slice(0, 80)
  if (!stem || /^image$/i.test(stem)) {
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
    stem = `image-${stamp}`
  }
  return `${stem}.${ext}`
}

/** 文件已存在时依次尝试 name-1.ext、name-2.ext … */
export function uniqueAssetName(name: string, exists: (candidate: string) => boolean): string {
  if (!exists(name))
    return name
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot) : ''
  for (let i = 1; i < 10000; i++) {
    const candidate = `${stem}-${i}${ext}`
    if (!exists(candidate))
      return candidate
  }
  return `${stem}-${Date.now()}${ext}`
}

/** 写进 Markdown 的相对路径 */
export function markdownImagePath(dir: string, name: string): string {
  return (dir + '/' + name).replace(/[\s()[\]'&]/g, c => '%' + c.charCodeAt(0).toString(16))
}
