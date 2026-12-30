import type { MarkdownConfig } from '@lezer/markdown'
import { blockMath, inlineMath } from '../../../shared/math'

// Let the Markdown parser handle code, escapes, and incremental reparsing.
// A leaf parser can abandon an unterminated display without consuming the
// remaining document or hiding subsequent Markdown.
export const mathMarkdown: MarkdownConfig = {
  defineNodes: ['InlineMath', { name: 'BlockMath', block: true }],
  parseInline: [{
    name: 'InlineMath',
    parse(cx, next, pos) {
      if (next !== 36 || cx.char(pos - 1) === 36) return -1
      const match = inlineMath.exec(cx.slice(pos, cx.end))
      return match ? cx.addElement(cx.elt('InlineMath', pos, pos + match[0].length)) : -1
    },
  }],
  parseBlock: [{
    name: 'BlockMath',
    after: 'IndentedCode',
    endLeaf: (_, line, leaf) => !leaf.content.startsWith('$$') && line.text.startsWith('$$', line.pos),
    parse(cx, line) {
      const match = blockMath.exec(line.text.slice(line.pos))
      if (!match?.[1].trim()) return false
      cx.addElement(cx.elt('BlockMath', cx.lineStart + line.pos, cx.lineStart + line.text.length))
      cx.nextLine()
      return true
    },
    leaf(_, leaf) {
      if (!leaf.content.startsWith('$$')) return null
      return {
        nextLine(cx, line) {
          if (!line.text.trimEnd().endsWith('$$')) return false
          const match = blockMath.exec(`${leaf.content}\n${line.text}`)
          if (!match?.[1].trim()) return false
          cx.addLeafElement(leaf, cx.elt('BlockMath', leaf.start, cx.lineStart + line.text.length))
          cx.nextLine()
          return true
        },
        finish: () => false,
      }
    },
  }],
}
