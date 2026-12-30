import type { MarkedExtension, Token, Tokens } from 'marked'
import { headingSlugger, stripInlineMarkdown, tocHierarchy, tocLine } from './headings'

export interface TocEntry {
  id: string
  text: string
  depth: number
}

export type IndexedHeading = Tokens.Heading & { id?: string }

// Word uses the lexer directly, so it calls this same hook explicitly.
export function indexHeadings(tokens: Token[]) {
  const nextId = headingSlugger()
  const headings: { level: number, id: string, text: string }[] = []
  for (const token of tokens) {
    if (token.type !== 'heading') continue
    const heading = token as IndexedHeading
    const text = stripInlineMarkdown(heading.text.replace(/\s*\n\s*/g, ' '))
    heading.id = nextId(text)
    headings.push({ level: heading.depth, id: heading.id, text })
  }
  const entries = tocHierarchy(headings)
  for (const token of tokens) {
    if (token.type === 'toc')
      token.entries = entries
  }
  return tokens
}

export const markedToc: MarkedExtension = {
  hooks: { processAllTokens: indexHeadings },
  extensions: [{
    name: 'toc',
    level: 'block',
    start(src) {
      const pos = src.search(/\n {0,3}\[toc\][ \t]*(?=\n|$)/i)
      return pos < 0 ? -1 : pos + 1
    },
    tokenizer(src) {
      const raw = tocLine.exec(src)?.[0]
      if (raw && this.lexer.state.top)
        return { type: 'toc', raw }
      return undefined
    },
    renderer({ entries, raw }) {
      if (!entries) return raw
      const links = (entries as TocEntry[]).map(({ id, text, depth }) => {
        const label = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        return `<a href="#${id}" style="display:block;margin-left:${depth * 1.5}em">${label || id}</a>`
      })
      return `<nav class="toc" aria-label="目录" style="margin:1em 0;line-height:1.8">${links.join('')}</nav>\n`
    },
  }],
}
