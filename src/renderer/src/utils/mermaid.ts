import DOMPurify from 'dompurify'
import type Mermaid from 'mermaid'

export type MermaidTheme = 'light' | 'dark' | 'marvel'

const marvelConfig = {
  theme: 'base',
  themeVariables: {
    darkMode: true,
    background: '#0e1424',
    primaryColor: '#172138',
    primaryTextColor: '#eef2ff',
    primaryBorderColor: '#e23636',
    secondaryColor: '#1d2942',
    secondaryTextColor: '#eef2ff',
    secondaryBorderColor: '#8ecfff',
    tertiaryColor: '#131b2e',
    tertiaryTextColor: '#eef2ff',
    tertiaryBorderColor: '#596b91',
    lineColor: '#f5b82e',
    textColor: '#eef2ff',
    titleColor: '#fff8e7',
    mainBkg: '#172138',
    nodeBorder: '#e23636',
    nodeTextColor: '#eef2ff',
    clusterBkg: '#131b2e',
    clusterBorder: '#596b91',
    edgeLabelBackground: '#0e1424',
    noteBkgColor: '#3b321c',
    noteTextColor: '#fff8e7',
    noteBorderColor: '#f5b82e',
    actorBkg: '#172138',
    actorBorder: '#e23636',
    actorTextColor: '#eef2ff',
    actorLineColor: '#9aa7c3',
    signalColor: '#eef2ff',
    signalTextColor: '#eef2ff',
    labelBoxBkgColor: '#172138',
    labelBoxBorderColor: '#596b91',
    labelTextColor: '#eef2ff',
    loopTextColor: '#eef2ff',
    pie1: '#e23636',
    pie2: '#f5b82e',
    pie3: '#8ecfff',
    pie4: '#c5b5ff',
    pie5: '#8edfd2',
    pieStrokeColor: '#0e1424',
    pieTitleTextColor: '#fff8e7',
    pieLegendTextColor: '#eef2ff',
    pieSectionTextColor: '#0e1424',
  },
} as const

let sequence = 0
let pending = Promise.resolve()

// initialize() changes global settings. Queue it together with the complete
// render so another editor theme or a print/WeChat job can't change it mid-flight.
function withTheme<T>(theme: MermaidTheme | 'neutral', render: (mermaid: typeof Mermaid) => Promise<T>): Promise<T> {
  const result = pending.then(async () => {
    const { default: mermaid } = await import('mermaid')
    mermaid.initialize(theme === 'marvel'
      ? { startOnLoad: false, ...marvelConfig }
      : { startOnLoad: false, theme: theme === 'light' ? 'default' : theme, ...(theme === 'neutral' && { htmlLabels: false }) })
    return render(mermaid)
  })
  pending = result.then(() => {}, () => {})
  return result
}

export function renderMermaid(code: string, theme: MermaidTheme | 'neutral') {
  return withTheme(theme, async (mermaid) => {
    // Pass the source through unchanged so explicit diagram directives still apply.
    await mermaid.parse(code)
    const { svg } = await mermaid.render(`lb-mmd-${++sequence}`, code)
    return DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, ADD_TAGS: ['foreignObject'] })
  })
}

export function renderWeChatDiagrams(nodes: NodeListOf<HTMLElement>) {
  return withTheme('light', mermaid => mermaid.run({ nodes, suppressErrors: true }))
}
