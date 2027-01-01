import { uploadSources } from './image-batch'

interface Destination {
  host: string
  upload: (src: string) => Promise<string>
}

/** Only operates on a detached copy. Never publish a temporary upload placeholder. */
export async function prepareImagesForCopy(article: HTMLElement, active: () => boolean, destination: Destination | undefined, confirm: (message: string) => boolean) {
  const images = Array.from(article.querySelectorAll('img'))
  const sources = images.map(img => img.getAttribute('src')?.trim() || '')
  if (sources.some(src => src.startsWith('capydown-uploading://')))
    throw new Error('图片还在上传，请稍后再复制')
  const local = [...new Set(sources.filter(src => src && !/^(?:[a-z][\w+.-]*:|[\\/#?])/i.test(src)))]
  if (destination && local.length) {
    const files = local.slice(0, 4).join('\n')
    const send = confirm(`上传 ${local.length} 张图片到 ${destination.host}？\n${files}${local.length > 4 ? '\n…' : ''}\n只替换复制内容中的链接，原文保持不变。取消可跳过上传。`)
    if (send) {
      const urls = new Map<string, string>()
      let pending = local
      do {
        const uploaded = await uploadSources(pending, active, destination.upload)
        if (!active()) return false
        uploaded.forEach((url, src) => urls.set(src, url))
        pending = pending.filter(src => !urls.has(src))
      } while (pending.length && confirm(`${pending.length} 张上传失败。重试失败的图片？`))
      images.forEach((img, i) => {
        const url = urls.get(sources[i])
        if (url) img.setAttribute('src', url)
      })
    }
  }
  const remaining = images.filter(img => !/^https?:\/\//i.test(img.getAttribute('src')?.trim() || '')).length
  return active() && (!remaining || confirm(`有 ${remaining} 张图片使用本地或非网络地址，粘贴后可能不显示。继续复制并在公众号后台补图？`))
}
