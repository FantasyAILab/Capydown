import katex from 'katex'
import type { MarkedExtension } from 'marked'

// The first unescaped dollar must close the expression. Don't search past
// another price, a code span, or a line break for a more convenient match.
export const inlineMath = /^\$(?![\s$]|\d[\d,.]*\s+\\\$)((?:\\[^\n]|[^\\$`\n])+)(?<!\s)\$(?![\d$])/
export const blockMath = /^ {0,3}\$\$(?!\$)((?:\\[\s\S]|[^\\$])+?)\$\$[ \t]*(?=\n|$)/

export function renderMath(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex, { displayMode, output: 'htmlAndMathml', trust: false, maxSize: 50 })
  }
  catch {
    const escaped = tex.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    return `<span class="katex-error" style="color:#c74440">公式错误：${escaped}</span>`
  }
}

export const markedMath: MarkedExtension = {
  extensions: [{
    name: 'inlineMath',
    level: 'inline',
    start: src => src.indexOf('$'),
    tokenizer(src) {
      const match = inlineMath.exec(src)
      return match ? { type: 'inlineMath', raw: match[0], text: match[1] } : undefined
    },
    renderer: token => renderMath(token.text, false),
  }, {
    name: 'blockMath',
    level: 'block',
    start(src) {
      const at = src.search(/\n {0,3}\$\$/)
      return at < 0 ? -1 : at + 1
    },
    tokenizer(src) {
      const match = blockMath.exec(src)
      return match?.[1].trim() ? { type: 'blockMath', raw: match[0], text: match[1].trim() } : undefined
    },
    renderer: token => `<div style="overflow-x:auto;break-inside:avoid">${renderMath(token.text, true)}</div>\n`,
  }],
}
