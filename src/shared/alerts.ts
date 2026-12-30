import type { TokenizerExtension } from 'marked'

const variants = [
  { type: 'note', title: 'Note', icon: 'ⓘ', color: '#0969DA' },
  { type: 'tip', title: 'Tip', icon: '💡', color: '#1A7F37' },
  { type: 'important', title: 'Important', icon: '❗', color: '#8250DF' },
  { type: 'warning', title: 'Warning', icon: '⚠', color: '#9A6700' },
  { type: 'caution', title: 'Caution', icon: '⛔', color: '#CF222E' },
] as const

export type AlertVariant = typeof variants[number]

export function alertMarker(source: string) {
  const match = /^ {0,3}>[ \t]*\[!([a-z]+)\][ \t]*(?=\n|$)/i.exec(source)
  if (!match) return undefined
  const variant = variants.find(v => v.type === match[1].toLowerCase())
  return variant && { variant, raw: match[0] }
}

export const alertTokenizer: TokenizerExtension = {
  name: 'alert',
  level: 'block',
  tokenizer(src) {
    const marker = alertMarker(src)
    if (!marker) return undefined
    // Leave the first quote line empty so Marked parses the body normally,
    // including lists, inline formatting, references and extra paragraphs.
    const quote = this.lexer.options.tokenizer?.blockquote('>' + src.slice(marker.raw.length))
    if (!quote) return undefined
    return { ...quote, type: 'alert', variant: marker.variant, raw: marker.raw + quote.raw.slice(1) }
  },
}
