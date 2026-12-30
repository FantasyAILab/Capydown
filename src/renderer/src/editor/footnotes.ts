import { syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { MarkdownConfig } from '@lezer/markdown'
import { definitionText, noteDefinition, noteIndent, noteReference, numberFootnotes } from '../../../shared/footnotes'
import { frontMatterLength } from './markdown-utils'

export const footnoteMarkdown: MarkdownConfig = {
  defineNodes: ['FootnoteReference', { name: 'FootnoteDefinition', block: true }],
  parseInline: [{
    name: 'FootnoteReference',
    before: 'Link',
    parse(cx, next, pos) {
      if (next !== 91 || cx.char(pos + 1) !== 94)
        return -1
      const match = noteReference.exec(cx.slice(pos, cx.end))
      return match ? cx.addElement(cx.elt('FootnoteReference', pos, pos + match[0].length)) : -1
    },
  }],
  parseBlock: [{
    name: 'FootnoteDefinition',
    before: 'LinkReference',
    endLeaf: (_, line) => noteDefinition.test(line.text),
    parse(cx, line) {
      const match = noteDefinition.exec(line.text)
      if (!match)
        return false
      const from = cx.lineStart + line.pos
      let to = cx.lineStart + line.text.length
      while (cx.nextLine()) {
        if (!noteIndent.test(line.text) && (line.text.trim() || !noteIndent.test(cx.peekLine())))
          break
        to = cx.lineStart + line.text.length
      }
      cx.addElement(cx.elt('FootnoteDefinition', from, to))
      return true
    },
  }],
}

interface NoteTarget {
  number: number
  target: number
  text: string
}

const targets = new WeakMap<ReturnType<typeof syntaxTree>, Map<number, NoteTarget>>()

/** 按标记起点查询跳转目标。定义返回第一次引用，正文的每次引用都指向同一定义。 */
export function footnoteAt(state: EditorState, from: number): NoteTarget | undefined {
  const tree = syntaxTree(state)
  const cached = targets.get(tree)
  if (cached)
    return cached.get(from)
  const fm = frontMatterLength(state.doc.sliceString(0, Math.min(state.doc.length, 20000)))
  const definitions: { label: string, from: number, text: string }[] = []
  const references: { label: string, from: number }[] = []
  tree.iterate({
    enter(node) {
      if (node.from < fm)
        return
      if (node.name === 'FootnoteDefinition') {
        const raw = state.doc.sliceString(node.from, node.to)
        definitions.push({ from: node.from, label: noteDefinition.exec(raw)![1], text: definitionText(raw) })
      }
      if (node.name === 'FootnoteReference')
        references.push({ from: node.from, label: state.doc.sliceString(node.from + 2, node.to - 1) })
    },
  })
  const index = new Map<number, NoteTarget>()
  for (const { number, definition, references: refs } of numberFootnotes(definitions, references)) {
    index.set(definition.from, { number, target: refs[0].from, text: '返回正文' })
    for (const ref of refs)
      index.set(ref.from, { number, target: definition.from, text: definition.text })
  }
  targets.set(tree, index)
  return index.get(from)
}
