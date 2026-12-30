import { marked, type MarkedExtension, type Token, type Tokens } from 'marked'
import { definitionText, noteDefinition, noteReference, numberFootnotes } from './footnotes'

export interface FootnoteEntry {
  number: number
  tokens: Token[]
  backlinks: string[]
}

interface DefinitionToken extends Tokens.Generic {
  label: string
  tokens: Token[]
}

interface ReferenceToken extends Tokens.Generic {
  label: string
  number?: number
  anchor?: string
}

/** Marked's lexer alone (used by Word) does not run processAllTokens. */
export function indexFootnoteTokens(tokens: Token[]) {
  const definitions: DefinitionToken[] = []
  const references: ReferenceToken[] = []
  marked.walkTokens(tokens, (token) => {
    if (token.type === 'footnoteDefinition')
      definitions.push(token as DefinitionToken)
    if (token.type === 'footnoteReference')
      references.push(token as ReferenceToken)
  })
  const entries: FootnoteEntry[] = []
  for (const { number, definition, references: refs } of numberFootnotes(definitions, references)) {
    const backlinks = refs.map((ref, i) => {
      ref.number = number
      ref.anchor = `fnref_${number}_${i + 1}`
      return ref.anchor
    })
    entries.push({ number, tokens: definition.tokens, backlinks })
  }
  if (entries.length)
    tokens.push({ type: 'footnoteSection', raw: '', entries })
  return tokens
}

// Register once per parser. All mutable state belongs to the current token list.
export const markedFootnotes: MarkedExtension = {
  hooks: { processAllTokens: indexFootnoteTokens },
  extensions: [
    {
      name: 'footnoteDefinition',
      level: 'block',
      start(src) {
        // Marked passes the rest of the input after the first character.
        const newline = src.search(/\n {0,3}\[\^[^\s[\]]+\]:/)
        return newline < 0 ? -1 : newline + 1
      },
      tokenizer(src) {
        const match = noteDefinition.exec(src)
        if (!match)
          return undefined
        const raw = /^[^\n]*(?:\n(?:[ \t]*\n)?(?: {4}| {0,3}\t)[^\n]*)*/.exec(src)![0]
        const text = definitionText(raw).replace(/\n/g, '  \n')
        return { type: 'footnoteDefinition', raw, label: match[1], tokens: this.lexer.inline(text) }
      },
      renderer: () => '',
    },
    {
      name: 'footnoteReference',
      level: 'inline',
      tokenizer(src) {
        const match = noteReference.exec(src)
        return match ? { type: 'footnoteReference', raw: match[0], label: match[1] } : undefined
      },
      renderer({ number, anchor, raw }) {
        if (!number)
          return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        return `<sup class="footnote-ref" id="${anchor}"><a href="#fn_${number}">${number}</a></sup>`
      },
    },
    {
      name: 'footnoteSection',
      renderer({ entries }) {
        const items = (entries as FootnoteEntry[]).map(({ number, tokens, backlinks }) => {
          const links = backlinks.map(id => `<a href="#${id}" aria-label="返回正文">↩</a>`).join(' ')
          return `<li id="fn_${number}">${this.parser.parseInline(tokens)} ${links}</li>`
        })
        return `<section class="footnotes" style="font-size: 0.9em"><hr><ol style="list-style: decimal; padding-left: 1.5em">${items.join('')}</ol></section>`
      },
    },
  ],
}
