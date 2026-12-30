import { EditorView, type WidgetType } from '@codemirror/view'
import { parseHTML } from 'linkedom'
import mermaid from 'mermaid'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MarkdownEditor } from '../../src/renderer/src/editor'
import { type MermaidTheme, renderMermaid, renderWeChatDiagrams } from '../../src/renderer/src/utils/mermaid'

vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    parse: vi.fn(),
    render: vi.fn(async () => ({ svg: '<svg/>' })),
    run: vi.fn(),
  },
}))
vi.mock('dompurify', () => ({ default: { sanitize: (svg: string) => svg } }))

let editor: MarkdownEditor | undefined
afterEach(() => {
  editor?.destroy()
  editor = undefined
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

function mount(code: string, render: (code: string, theme: MermaidTheme) => Promise<string>) {
  const { window, document } = parseHTML('<html><head></head><body></body></html>')
  vi.stubGlobal('window', window)
  vi.stubGlobal('document', document)
  vi.stubGlobal('MutationObserver', window.MutationObserver)
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  document.getSelection = () => null
  document.hasFocus = () => false
  editor = new MarkdownEditor({
    parent: document.body,
    preview: { resolveImage: src => src, renderMermaid: render, mermaidTheme: 'light' },
  })
  editor.loadDocument(`intro\n\n~~~mermaid\n${code}\n~~~`)
  return editor
}

function diagramWidget(view: EditorView): WidgetType {
  const diagrams: WidgetType[] = []
  for (const set of view.state.facet(EditorView.decorations)) {
    if (typeof set === 'function') continue
    set.between(0, view.state.doc.length, (_, __, deco) => {
      if (deco.spec.widget?.theme) diagrams.push(deco.spec.widget)
    })
  }
  expect(diagrams).toHaveLength(1)
  return diagrams[0]
}

describe('Mermaid themes', () => {
  it('isolates the Marvel dark palette from Night and light renders', async () => {
    const code = 'graph LR; A-->B'
    await renderMermaid(code, 'marvel')
    expect(mermaid.initialize).toHaveBeenLastCalledWith({
      startOnLoad: false,
      theme: 'base',
      themeVariables: expect.objectContaining({ darkMode: true, background: '#0e1424', lineColor: '#f5b82e' }),
    })
    await renderMermaid(code, 'dark')
    expect(mermaid.initialize).toHaveBeenLastCalledWith({ startOnLoad: false, theme: 'dark' })
  })

  it('refreshes the visible widget on a theme-only change and caches each theme separately', async () => {
    const code = 'graph TD; A-->B'
    const calls: [string, MermaidTheme][] = []
    const ed = mount(code, async (source, theme) => {
      calls.push([source, theme])
      return `<svg data-theme="${theme}"></svg>`
    })
    const visible = () => ed.view.dom.querySelector('.cm-lp-mermaid svg')?.getAttribute('data-theme')
    const original = ed.view.state
    const light = diagramWidget(ed.view)
    await Promise.resolve()
    expect(visible()).toBe('light')
    ed.setMermaidTheme('dark')
    expect(visible()).toBeUndefined()
    const dark = diagramWidget(ed.view)
    expect(dark.eq(light)).toBe(false)
    await Promise.resolve()
    expect(visible()).toBe('dark')
    ed.setMermaidTheme('light')
    expect(visible()).toBe('light')
    expect(light.eq(diagramWidget(ed.view))).toBe(true)
    ed.setMermaidTheme('dark')
    expect(visible()).toBe('dark')
    expect(calls).toEqual([[code, 'light'], [code, 'dark']])
    expect(ed.view.state.doc).toBe(original.doc)
    expect(ed.view.state.selection.eq(original.selection)).toBe(true)
  })

  it('uses the current theme for restored documents and after leaving source mode', async () => {
    const ed = mount('graph TD; First-->Second', async (_, theme) => `<svg>${theme}</svg>`)
    await Promise.resolve()
    ed.sessions.save('first.md', 'saved')
    ed.loadDocument('another document')
    ed.setSourceMode(true)
    ed.setMermaidTheme('dark')
    expect(ed.restoreDocument('first.md', 'saved')).toBe(true)
    expect(ed.view.dom.querySelector('.cm-lp-mermaid')).toBeNull()
    ed.setSourceMode(false)
    await Promise.resolve()
    expect(ed.view.dom.querySelector('.cm-lp-mermaid')?.textContent).toBe('dark')
  })

  it('does not let a late light render repaint a dark diagram', async () => {
    let complete!: (svg: string) => void
    const delayed = new Promise<string>((resolve) => { complete = resolve })
    const ed = mount('graph TD; X-->Y', (_, theme) => theme === 'light' ? delayed : Promise.resolve('<svg>dark</svg>'))
    ed.setMermaidTheme('dark')
    await Promise.resolve()
    complete('<svg>light</svg>')
    await delayed
    expect(ed.view.dom.querySelector('.cm-lp-mermaid')?.textContent).toBe('dark')
    ed.setMermaidTheme('light')
    expect(ed.view.dom.querySelector('.cm-lp-mermaid')?.textContent).toBe('light')
  })

  it('continues the render queue after invalid diagram syntax', async () => {
    vi.mocked(mermaid.parse).mockRejectedValueOnce(new Error('invalid diagram'))
    const invalid = renderMermaid('invalid', 'dark')
    const valid = renderMermaid('graph LR; A-->B', 'light')
    await expect(invalid).rejects.toThrow('invalid diagram')
    await expect(valid).resolves.toContain('<svg')
    expect(mermaid.initialize).toHaveBeenLastCalledWith({ startOnLoad: false, theme: 'default' })
  })

  it('keeps global Mermaid settings stable across queued editor, print and WeChat renders', async () => {
    const { document } = parseHTML('<html><body><pre></pre></body></html>')
    const code = 'graph LR; A-->B'
    const calls: string[] = []
    vi.mocked(mermaid.initialize).mockImplementation(config => { calls.push(config.theme!) })
    vi.mocked(mermaid.render).mockImplementation(async () => {
      calls.push('render')
      return { svg: '<svg/>', diagramType: 'flowchart' }
    })
    await Promise.all([
      renderMermaid(code, 'dark'),
      renderMermaid(code, 'light'),
      renderMermaid(code, 'neutral'),
      renderWeChatDiagrams(document.querySelectorAll('pre')),
    ])
    expect(calls).toEqual(['dark', 'render', 'default', 'render', 'neutral', 'render', 'default'])
    expect(mermaid.run).toHaveBeenCalledOnce()
  })
})
