import { DOMParser } from 'linkedom/worker'
import type { Token } from 'marked'

/** Flatten HTML in source order, keeping images and breaks as Word runs. */
export function htmlRuns(source: string, pageWidth: number, warnings: string[]): Token[] {
  const doc = new DOMParser().parseFromString(`<html><body>${source}</body></html>`, 'text/html')
  const runs: Token[] = []
  let simplified = false
  function visit(node: Node) {
    if (node.nodeType === 3) {
      const text = node.textContent || ''
      runs.push({ type: 'wordText', text, raw: text })
      return
    }
    if (node.nodeType !== 1) return
    const el = node as HTMLElement
    switch (el.localName) {
      case 'img': {
        const width = (el.style.width || el.getAttribute('width') || '').trim().match(/^(\d+(?:\.\d+)?)(px|%)?$/i)
        const pixels = width ? Number(width[1]) * (width[2] === '%' ? pageWidth / 100 : 1) : undefined
        runs.push({ type: 'image', href: el.getAttribute('src') || '', text: el.getAttribute('alt') || '', raw: '', pixels })
        return
      }
      case 'br':
        runs.push({ type: 'br', raw: '<br>' })
        return
      case 'script':
      case 'style':
        simplified = true
        return
      case 'p':
      case 'div':
      case 'span':
        break
      default:
        simplified = true
    }
    el.childNodes.forEach(visit)
  }
  doc.body.childNodes.forEach(visit)
  if (simplified) warnings.push('复杂 HTML 已简化为文字和图片')
  return runs
}
