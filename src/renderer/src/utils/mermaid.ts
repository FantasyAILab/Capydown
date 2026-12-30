import DOMPurify from 'dompurify'
import mermaid from 'mermaid'

export type MermaidTheme = 'light' | 'dark'

let sequence = 0
let pending = Promise.resolve()

// initialize() changes global settings. Queue it together with the complete
// render so another editor theme or a print/WeChat job can't change it mid-flight.
function withTheme<T>(theme: MermaidTheme | 'neutral', render: () => Promise<T>): Promise<T> {
  const result = pending.then(() => {
    mermaid.initialize({ startOnLoad: false, theme: theme === 'light' ? 'default' : theme })
    return render()
  })
  pending = result.then(() => {}, () => {})
  return result
}

export function renderMermaid(code: string, theme: MermaidTheme | 'neutral') {
  return withTheme(theme, async () => {
    // Pass the source through unchanged so explicit diagram directives still apply.
    await mermaid.parse(code)
    const { svg } = await mermaid.render(`lb-mmd-${++sequence}`, code)
    return DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, ADD_TAGS: ['foreignObject'] })
  })
}

export function renderWeChatDiagrams(nodes: NodeListOf<HTMLElement>) {
  return withTheme('light', () => mermaid.run({ nodes, suppressErrors: true }))
}
