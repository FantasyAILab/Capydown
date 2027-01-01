import { isolateHistory } from '@codemirror/commands'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import { relativeImages } from './image-links'

async function withTimeout(upload: () => Promise<string>, timeout: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const url = await Promise.race([
      upload(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('上传超时')), timeout)
      }),
    ])
    if (!/^https?:\/\//i.test(url)) throw new Error('图床未返回有效网址')
    return url.replace(/[\s<>"'()]/g, c => '%' + c.charCodeAt(0).toString(16))
  }
  finally {
    clearTimeout(timer)
  }
}

export async function batchImages(
  view: { state: EditorState, dispatch: (spec: TransactionSpec) => void },
  active: () => boolean,
  upload: (src: string) => Promise<string>,
  timeout = 60000,
) {
  const sources = [...new Set(relativeImages(view.state.doc.toString()).map(link => link.src))]
  const urls = await uploadSources(sources, active, upload, timeout)
  if (!active() || view.state.readOnly) return null
  // Reparse the latest text to account for typing, deletions and newly fenced examples.
  const changes = relativeImages(view.state.doc.toString()).flatMap(({ src, from, to, html }) => {
    const url = urls.get(src)
    if (!url) return []
    return [{ from, to, insert: html ? url.replaceAll('&', '&amp;') : url }]
  })
  if (changes.length) view.dispatch({ changes, annotations: isolateHistory.of('full') })
  return { succeeded: urls.size, failed: sources.length - urls.size }
}

export async function uploadSources(sources: string[], active: () => boolean, upload: (src: string) => Promise<string>, timeout = 60000) {
  const urls = new Map<string, string>()
  for (let i = 0; i < sources.length && active(); i += 4) {
    const group = sources.slice(i, i + 4)
    const results = await Promise.allSettled(group.map(src => withTimeout(() => upload(src), timeout)))
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') urls.set(group[index], result.value)
    })
  }
  return urls
}
