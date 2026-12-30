import {
  Math as Equation,
  type MathComponent,
  MathFraction,
  MathRadical,
  MathRun,
  MathSubScript,
  MathSubSuperScript,
  MathSuperScript,
  TextRun,
} from 'docx'
import katex from 'katex'
import { DOMParser } from 'linkedom/worker'

// Convert KaTeX's presentation MathML, never the duplicate TeX annotation.
// Grouping elements flatten into runs inside the surrounding Word equation.
function components(node: Element): MathComponent[] {
  const parts = Array.from(node.children, components)
  const [base, second, third] = parts
  switch (node.localName) {
    case 'mfrac': return [new MathFraction({ numerator: base, denominator: second })]
    case 'msqrt': return [new MathRadical({ children: parts.flat() })]
    case 'mroot': return [new MathRadical({ children: base, degree: second })]
    case 'msub':
    case 'munder': return [new MathSubScript({ children: base, subScript: second })]
    case 'msup':
    case 'mover': return [new MathSuperScript({ children: base, superScript: second })]
    case 'msubsup':
    case 'munderover': return [new MathSubSuperScript({ children: base, subScript: second, superScript: third })]
    case 'mspace': return [new MathRun(' ')]
    case 'mtable':
    case 'mtr': {
      const separator = node.localName === 'mtable' ? '; ' : '  '
      return parts.flatMap((part, i) => i ? [new MathRun(separator), ...part] : part)
    }
    default: return parts.length ? parts.flat() : [new MathRun(node.textContent ?? '')]
  }
}

export function wordMath(tex: string, displayMode: boolean): Equation | TextRun {
  try {
    const xml = katex.renderToString(tex, { output: 'mathml', displayMode, trust: false, maxSize: 50 })
    const root = new DOMParser().parseFromString(xml, 'text/xml').querySelector('semantics')?.firstElementChild
    if (root) return new Equation({ children: components(root) })
  }
  catch {
    // Keep an invalid expression legible without aborting the whole export.
  }
  return new TextRun({ text: tex, font: 'Cambria Math', color: 'C74440' })
}
