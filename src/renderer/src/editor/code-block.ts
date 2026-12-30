import { isolateHistory } from '@codemirror/commands'
import { syntaxTree } from '@codemirror/language'
import { type EditorState, MapMode, type Range, StateEffect, StateField, type TransactionSpec } from '@codemirror/state'
import { BlockWrapper, EditorView, WidgetType } from '@codemirror/view'

const languages = [
  'plaintext', 'typescript', 'javascript', 'python', 'bash', 'json', 'yaml', 'html', 'css', 'sql',
  'go', 'rust', 'java', 'markdown', 'mermaid', 'c', 'cpp', 'csharp', 'diff', 'kotlin', 'lua',
  'php', 'ruby', 'shell', 'swift', 'toml', 'tsx', 'jsx', 'vue', 'xml',
]

function fenceAt(state: EditorState, from: number) {
  if (from < 0 || from >= state.doc.length) return null
  const node = syntaxTree(state).resolve(from, 1).parent
  return node?.name === 'FencedCode' && node.from === from ? node : null
}

/** CodeText omits quote/list prefixes. Keep indentation, blank lines and the document's line endings. */
export function codeBlockBody(state: EditorState, from: number): string | null {
  const node = fenceAt(state, from)
  if (!node) return null
  const closing = node.getChildren('CodeMark')[1]
  const end = closing ? state.doc.lineAt(closing.from).from - 1 : node.to
  return node.getChildren('CodeText').map(part =>
    state.sliceDoc(part.from, Math.min(end, part.to))).join('')
}

export function setCodeLanguage(state: EditorState, from: number, language: string): TransactionSpec | null {
  const node = fenceAt(state, from)
  if (!node || state.readOnly || /[\s`]/.test(language)) return null
  const info = node.getChild('CodeInfo')
  const start = info?.from ?? node.getChild('CodeMark')!.to
  const current = info ? state.sliceDoc(start, info.to).split(/\s/, 1)[0] : ''
  if (current === language) return null
  return {
    changes: { from: start, to: start + current.length, insert: language },
    annotations: isolateHistory.of('full'),
    userEvent: 'input.codeLanguage',
  }
}

interface CodeOptions {
  numbers: boolean
  wrap: boolean
}

const defaults: CodeOptions = { numbers: false, wrap: true }
export const toggleCodeOption = StateEffect.define<{ from: number, option: keyof CodeOptions }>()
const scrollBody = BlockWrapper.create({ tagName: 'div', attributes: { class: 'cm-lp-code-scroll' } })

/** Options belong to the opening fence, even when other edits shift its position. */
export const codeBlockOptions = StateField.define<ReadonlyMap<number, CodeOptions>>({
  create: () => new Map(),
  update(previous, tr) {
    if (!(tr.docChanged && previous.size) && !tr.effects.some(e => e.is(toggleCodeOption))) return previous
    const next = new Map<number, CodeOptions>()
    for (const [from, options] of previous) {
      const pos = tr.changes.mapPos(from, 1, MapMode.TrackAfter)
      if (pos != null && fenceAt(tr.state, pos)) next.set(pos, options)
    }
    for (const effect of tr.effects) {
      if (!effect.is(toggleCodeOption)) continue
      const { from, option } = effect.value
      const options = next.get(from) ?? defaults
      next.set(from, { ...options, [option]: !options[option] })
    }
    return next
  },
  provide: field => EditorView.blockWrappers.compute([field], (state) => {
    const wrappers: Range<BlockWrapper>[] = []
    for (const [from, options] of state.field(field)) {
      if (options.wrap) continue
      const node = fenceAt(state, from)
      if (!node) continue
      const closing = node.getChildren('CodeMark')[1]
      const start = state.doc.lineAt(from).to + 1
      const end = closing ? state.doc.lineAt(closing.from).from : node.to
      if (start < end) wrappers.push(scrollBody.range(start, end))
    }
    return BlockWrapper.set(wrappers, true)
  }),
})

export function codeOptions(state: EditorState, from: number): CodeOptions {
  return state.field(codeBlockOptions, false)?.get(from) ?? defaults
}

export class CodeLangWidget extends WidgetType {
  constructor(readonly from: number, readonly lang: string, readonly options: CodeOptions, readonly readOnly: boolean) {
    super()
  }

  eq(other: CodeLangWidget): boolean {
    return this.from === other.from && this.lang === other.lang && this.options === other.options && this.readOnly === other.readOnly
  }

  toDOM(view: EditorView): HTMLElement {
    const tools = document.createElement('span')
    tools.className = 'cm-lp-code-tools'
    tools.setAttribute('role', 'group')
    tools.setAttribute('aria-label', '代码块工具')
    const select = document.createElement('select')
    select.className = 'cm-lp-code-lang'
    select.disabled = this.readOnly
    select.setAttribute('aria-label', '代码语言')
    for (const name of new Set(['', ...languages, this.lang])) {
      const option = document.createElement('option')
      option.value = name
      option.textContent = name || '选择语言'
      option.selected = name === this.lang
      select.append(option)
    }
    select.addEventListener('change', () => {
      const edit = setCodeLanguage(view.state, this.from, select.value)
      if (edit) view.dispatch(edit)
      view.focus()
    })
    tools.append(select)

    function button(label: string, run: () => void) {
      const el = document.createElement('button')
      el.type = 'button'
      el.textContent = label
      el.addEventListener('mousedown', event => event.preventDefault())
      el.addEventListener('click', run)
      tools.append(el)
      return el
    }
    for (const option of ['numbers', 'wrap'] as const) {
      const toggle = button(option === 'numbers' ? '行号' : '自动换行', () => {
        view.dispatch({ effects: toggleCodeOption.of({ from: this.from, option }) })
      })
      toggle.setAttribute('aria-pressed', String(this.options[option]))
    }
    const copy = button('复制', async () => {
      const body = codeBlockBody(view.state, this.from)
      if (body == null) return
      copy.disabled = true
      try {
        copy.textContent = await window.$api.clipboardWriteText(body) ? '已复制' : '复制失败'
      }
      catch {
        copy.textContent = '复制失败'
      }
      setTimeout(() => {
        copy.textContent = '复制'
        copy.disabled = false
      }, 1400)
    })
    copy.setAttribute('aria-live', 'polite')
    return tools
  }
}
