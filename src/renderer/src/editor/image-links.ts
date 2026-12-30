import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import * as path from 'path-browserify'
import { frontMatterLength } from './markdown-utils'

const parser = markdown({ base: markdownLanguage }).language.parser

/** URL ranges only, leaving alt text, titles, quotes and angle brackets untouched. */
export function imageLinks(source: string) {
  const links: { from: number, to: number, src: string, html: boolean }[] = []
  function add(from: number, to: number, html: boolean) {
    const raw = source.slice(from, to)
    if (html ? /^(['"])[\s\S]*\1$/.test(raw) : /^<.*>$/.test(raw)) {
      from++
      to--
    }
    if (to > from) links.push({ from, to, src: source.slice(from, to), html })
  }
  parser.parse(source).iterate({
    from: frontMatterLength(source),
    enter(ref) {
      const node = ref.node
      if (node.name === 'Image') {
        const url = node.getChild('URL')
        if (url) add(url.from, url.to, false)
        return false
      }
      if (node.name !== 'HTMLTag' && node.name !== 'HTMLBlock') return
      node.enter(node.from, 1)?.cursor().iterate(attr => {
        if (attr.name !== 'Attribute') return
        const tag = attr.node.parent?.getChild('TagName')
        const key = attr.node.getChild('AttributeName')
        const value = attr.node.lastChild
        if (tag && key && value && /^(Unquoted)?AttributeValue$/.test(value.name)
          && source.slice(tag.from, tag.to).toLowerCase() === 'img'
          && source.slice(key.from, key.to).toLowerCase() === 'src')
          add(value.from, value.to, true)
      })
      return false
    },
  })
  return links
}

export function relativeImages(source: string) {
  return imageLinks(source).filter(({ src }) => !/^(?:[a-z][\w+.-]*:|[\\/#?])/i.test(src))
}

export function movedImageChanges(source: string, original: string, target: string) {
  const dir = (file: string) => path.dirname('/' + file.replace(/\\/g, '/'))
  const before = dir(original)
  const after = dir(target)
  if (before === after) return []
  return relativeImages(source).flatMap(({ src, from, to }) => {
    const suffix = src.match(/[?#].*$/)?.[0] ?? ''
    try {
      const file = decodeURIComponent(src.slice(0, src.length - suffix.length)).replace(/\\/g, '/')
      if (file.startsWith('/')) return []
      const relative = path.relative(after, path.join(before, file))
      const insert = relative.split('/').map(segment => encodeURIComponent(segment)
        .replace(/['()]/g, c => '%' + c.charCodeAt(0).toString(16))).join('/') + suffix
      return insert === src ? [] : [{ from, to, insert }]
    }
    catch {
      return []
    }
  })
}
