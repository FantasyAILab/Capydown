import { syntaxTree } from '@codemirror/language'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin } from '@codemirror/view'
import { frontMatterEnd } from './markdown-utils'

const excluded = new Set([
  'FencedCode', 'CodeBlock', 'InlineCode', 'Link', 'Image', 'Autolink', 'LinkReference', 'URL',
  'InlineMath', 'BlockMath', 'Comment', 'CommentBlock', 'ProcessingInstruction', 'HTMLTag',
])
const skip = Decoration.mark({ attributes: { spellcheck: 'false' } })

export function spellcheckMarks(state: EditorState, from = 0, to = state.doc.length) {
  const marks: Range<Decoration>[] = []
  const metadata = frontMatterEnd(state.doc)
  if (from < metadata) marks.push(skip.range(0, metadata))
  const tree = syntaxTree(state)
  tree.iterate({
    from, to,
    enter(node) {
      if (node.to <= metadata) return false
      if (excluded.has(node.name)) {
        if (node.to > node.from) marks.push(skip.range(node.from, node.to))
        return false
      }
      return true
    },
  })

  // GFM leaves raw HTML blocks opaque and doesn't recognize local URLs.
  // Preserve prose between tags, including attributes with quoted '>' characters.
  const start = state.doc.lineAt(from).from
  const text = state.doc.sliceString(start, state.doc.lineAt(to).to)
  const extra = /<(code|pre|script|style|a)\b(?:[^<>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/\1\s*>|<\/?[a-z][\w:-]*(?:[^<>"']|"[^"]*"|'[^']*')*>|\b(?:https?|ftp):\/\/[^\s<>]+/gi
  for (const match of text.matchAll(extra)) {
    const pos = start + match.index!
    if (pos < metadata) continue
    const name = tree.resolve(pos, 1).name
    if (name === 'HTMLBlock' || name === 'HTMLTag' || (match[0][0] !== '<' && name !== 'URL'))
      marks.push(skip.range(pos, pos + match[0].length))
  }
  return Decoration.set(marks, true)
}

const exclusions = ViewPlugin.define((view) => {
  const build = () => spellcheckMarks(view.state, view.viewport.from, view.viewport.to)
  return {
    decorations: build(),
    update(update) {
      if (update.docChanged || update.viewportChanged || syntaxTree(update.startState) !== syntaxTree(update.state))
        this.decorations = build()
    },
  }
}, { decorations: plugin => plugin.decorations })

export function spellcheckExtension(enabled: boolean): Extension {
  return [
    EditorView.contentAttributes.of({ spellcheck: String(enabled), autocorrect: 'off', autocapitalize: 'off' }),
    enabled ? exclusions : [],
  ]
}
