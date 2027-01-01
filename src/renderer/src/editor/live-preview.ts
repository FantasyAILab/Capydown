/**
 * Typora 式「实时预览」：
 * 文档内容永远是原始 Markdown 文本（磁盘文件就是唯一事实来源），这里只用 CodeMirror 6 的
 * Decoration 改变显示 —— 隐藏语法标记、把图片 / 表格 / 分割线 / 任务框画成部件。
 * 正文可原位编辑，光标进入语法标记时再显示相应源码。
 */
import { proseEdit } from './prose-edit'
import type { Extension, Range, SelectionRange } from '@codemirror/state'
import { syntaxTree } from '@codemirror/language'
import { EditorState, Facet, Prec, StateEffect, StateField } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, keymap, ViewPlugin, WidgetType } from '@codemirror/view'
import type { MermaidTheme } from '../utils/mermaid'
import { linkContextAt, resolveLink } from './affordances'
import { codeBlockOptions, CodeLangWidget, codeOptions, toggleCodeOption } from './code-block'
import { inlineSelection } from './inline-selection'
import { imageControls } from './image-controls'
import { footnoteAt } from './footnotes'
import { deleteInlineBoundary } from './format'
import { blockHtmlWidget, editableHtmlBlock, editableHtmlFallback, htmlContainers, type HtmlPreviewOptions, inlineHtmlRanges, insideHtmlSource, renderedEntity } from './html-preview'
import { deleteHtmlBoundary, htmlEditing, htmlTag } from './html-editing'
import { alertMarker, type AlertVariant } from '../../../shared/alerts'
import { renderMath } from '../../../shared/math'
import { tocHierarchy, tocLine } from '../../../shared/headings'
import { extractOutline, frontMatterEnd, type OutlineItem } from './markdown-utils'
import { tableEditing } from './table-editing'
import { tableMouseSelection } from './table-pointer'

type SyntaxNode = ReturnType<typeof syntaxTree>['topNode']

export interface LivePreviewConfig extends HtmlPreviewOptions {
  /** 渲染 mermaid 图，返回 SVG 字符串 */
  renderMermaid?: (code: string, theme: MermaidTheme) => Promise<string>
  mermaidTheme?: MermaidTheme
}

export const livePreviewConfig = Facet.define<LivePreviewConfig, LivePreviewConfig>({
  combine: values => values[0] ?? {
    resolveImage: src => src,
  },
})

// ---------------------------------------------------------------------------
// 部件
// ---------------------------------------------------------------------------

function placeCursor(view: EditorView, dom: HTMLElement, offset = 0) {
  try {
    const pos = view.posAtDOM(dom) + offset
    view.dispatch({ selection: { anchor: Math.min(pos, view.state.doc.length) }, userEvent: 'select.pointer' })
    view.focus()
  }
  catch {}
}

class ImageWidget extends WidgetType {
  constructor(
    readonly src: string, readonly alt: string, readonly editing: boolean,
    readonly source: string, readonly title?: string,
  ) {
    super()
  }

  eq(other: ImageWidget) {
    return other.source === this.source && other.src === this.src
      && other.title === this.title && other.editing === this.editing
  }

  toDOM(view: EditorView) {
    const wrap = document.createElement('span')
    wrap.className = `cm-lp-image${this.editing ? ' is-editing' : ''}`
    if (this.src.startsWith('capydown-uploading://')) {
      wrap.textContent = this.alt
      return wrap
    }
    const img = document.createElement('img')
    img.alt = this.alt
    img.draggable = false
    img.onload = () => view.requestMeasure()
    img.onerror = () => {
      wrap.classList.add('is-broken')
      wrap.setAttribute('data-label', `图片无法加载：${this.alt || this.src}`)
      view.requestMeasure()
    }
    try {
      // 解析器自带缓存：已读取过的本地图片会同步返回 data URL，避免光标进出时闪烁
      const resolved = view.state.facet(livePreviewConfig).resolveImage(this.src)
      if (typeof resolved === 'string')
        img.src = resolved
      else
        resolved.then((url) => { img.src = url }).catch(() => img.onerror?.(new Event('error')))
    }
    catch {
      img.onerror?.(new Event('error'))
    }
    if (this.title) img.title = this.title
    wrap.appendChild(img)
    imageControls(view, wrap, img, this.source, this, this.editing)
    return wrap
  }

  ignoreEvent(event: Event) {
    return this.editing || (event.type !== 'mousedown' && event.type !== 'contextmenu')
  }
}

class MathWidget extends WidgetType {
  constructor(readonly tex: string, readonly display: boolean) {
    super()
  }

  eq(other: MathWidget) {
    return this.tex === other.tex && this.display === other.display
  }

  toDOM(view: EditorView) {
    const el = document.createElement(this.display ? 'div' : 'span')
    el.className = 'cm-lp-math'
    if (this.display) el.style.overflowX = 'auto'
    el.innerHTML = renderMath(this.tex, this.display)
    el.addEventListener('mousedown', (event) => {
      event.preventDefault()
      placeCursor(view, el, this.display ? 2 : 1)
    })
    return el
  }
}

class HrWidget extends WidgetType {
  eq() {
    return true
  }

  toDOM() {
    const el = document.createElement('span')
    el.className = 'cm-lp-hr'
    return el
  }
}

const BULLETS = ['•', '◦', '▪']
class BulletWidget extends WidgetType {
  constructor(readonly depth: number) {
    super()
  }

  eq(other: BulletWidget) {
    return other.depth === this.depth
  }

  toDOM() {
    const el = document.createElement('span')
    el.className = 'cm-lp-bullet'
    el.textContent = BULLETS[this.depth % BULLETS.length]
    return el
  }
}

class AlertWidget extends WidgetType {
  constructor(readonly variant: AlertVariant) {
    super()
  }

  eq(other: AlertWidget) { return other.variant === this.variant }

  toDOM(view: EditorView) {
    const title = document.createElement('span')
    title.className = 'cm-lp-alert-title'
    title.textContent = `${this.variant.icon} ${this.variant.title}`
    title.addEventListener('click', () => placeCursor(view, title, 2))
    return title
  }
}

class TocWidget extends WidgetType {
  constructor(readonly entries: (OutlineItem & { depth: number })[]) {
    super()
  }

  toDOM(view: EditorView) {
    const nav = document.createElement('nav')
    nav.className = 'cm-lp-toc'
    nav.setAttribute('aria-label', '目录')
    if (!this.entries.length) nav.textContent = '暂无标题'
    for (const { line, depth, text } of this.entries) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = text || '未命名标题'
      button.style.marginLeft = `${depth * 1.5}em`
      button.addEventListener('mousedown', e => e.preventDefault())
      button.addEventListener('click', () => {
        view.dispatch({ selection: { anchor: view.state.doc.line(line + 1).from }, scrollIntoView: true })
        view.focus()
      })
      nav.append(button)
    }
    nav.addEventListener('click', (e) => {
      if (e.target === nav) placeCursor(view, nav)
    })
    return nav
  }
}

class FootnoteWidget extends WidgetType {
  constructor(readonly number: number, readonly target: number, readonly title: string, readonly back: boolean) {
    super()
  }

  eq(other: FootnoteWidget) {
    return this.number === other.number && this.target === other.target && this.title === other.title && this.back === other.back
  }

  toDOM(view: EditorView) {
    const badge = document.createElement('button')
    badge.type = 'button'
    badge.className = this.back ? 'cm-lp-footnote is-definition' : 'cm-lp-footnote'
    badge.title = this.title
    badge.textContent = this.back ? `${this.number} ↩` : String(this.number)
    badge.setAttribute('aria-label', this.back ? '返回正文' : `脚注 ${this.number}：${this.title}`)
    badge.addEventListener('mousedown', e => e.preventDefault())
    badge.addEventListener('click', () => {
      view.dispatch({ selection: { anchor: this.target }, scrollIntoView: true, userEvent: 'select.pointer' })
      view.focus()
    })
    return badge
  }
}

class CheckboxWidget extends WidgetType {
  constructor(readonly from: number, readonly checked: boolean, readonly disabled: boolean) {
    super()
  }

  eq(other: CheckboxWidget): boolean {
    return other.from === this.from && other.checked === this.checked && other.disabled === this.disabled
  }

  updateDOM(box: HTMLInputElement, _view: EditorView, previous: CheckboxWidget): boolean {
    if (previous.from !== this.from) return false
    box.checked = this.checked
    box.disabled = this.disabled
    return true
  }

  toDOM(view: EditorView): HTMLInputElement {
    const box = document.createElement('input')
    box.type = 'checkbox'
    box.className = 'cm-lp-task'
    box.checked = this.checked
    box.disabled = this.disabled
    box.setAttribute('aria-label', '切换任务完成状态')
    box.addEventListener('mousedown', (e) => {
      if (e.button === 0) e.preventDefault()
    })
    // The browser activates a checkbox on click or Space, after the press
    // has finished. The source position belongs to this particular task.
    box.addEventListener('change', () => {
      const state = view.state
      const marker = syntaxTree(state).resolveInner(this.from, 1)
      if (!view.contentDOM.contains(box) || state.readOnly || marker.name !== 'TaskMarker' || marker.from !== this.from)
        return
      view.dispatch({
        changes: { from: marker.from + 1, to: marker.to - 1, insert: box.checked ? 'x' : ' ' },
        userEvent: 'input.toggleTask',
      })
    })
    return box
  }

  ignoreEvent(): boolean {
    return true
  }
}

const MERMAID_CACHE_LIMIT = 64
const mermaidCache = new Map<string, string>()

class MermaidWidget extends WidgetType {
  constructor(readonly code: string, readonly theme: MermaidTheme) {
    super()
  }

  eq(other: MermaidWidget) {
    return other.code === this.code && other.theme === this.theme
  }

  get estimatedHeight() {
    return 240
  }

  toDOM(view: EditorView) {
    const wrap = document.createElement('div')
    wrap.className = 'cm-lp-block cm-lp-mermaid'
    const key = `v1:${this.theme}:${this.code}`
    const cached = mermaidCache.get(key)
    if (cached) {
      wrap.innerHTML = cached
    }
    else {
      wrap.textContent = '正在渲染图表…'
      const render = view.state.facet(livePreviewConfig).renderMermaid
      render?.(this.code, this.theme).then((svg) => {
        mermaidCache.set(key, svg)
        if (mermaidCache.size > MERMAID_CACHE_LIMIT)
          mermaidCache.delete(mermaidCache.keys().next().value!)
        if ((view.state.facet(livePreviewConfig).mermaidTheme ?? 'light') !== this.theme) return
        wrap.innerHTML = svg
        view.requestMeasure()
      }).catch(() => {
        wrap.classList.add('is-broken')
        wrap.textContent = 'Mermaid 图表语法有误，点击查看源码'
      })
    }
    wrap.addEventListener('mousedown', (e) => {
      e.preventDefault()
      placeCursor(view, wrap, 4)
    })
    return wrap
  }

  ignoreEvent() {
    return true
  }
}

// ---------------------------------------------------------------------------
// 鼠标拖选期间冻结装饰，避免语法标记出现 / 消失导致文字在鼠标下跳动
// ---------------------------------------------------------------------------

const setPointerSelecting = StateEffect.define<boolean>()
const pointerSelecting = StateField.define<EditorState | null>({
  create: () => null,
  update(value, tr) {
    for (const e of tr.effects) {
      if (e.is(setPointerSelecting))
        value = e.value ? value ?? tr.startState : null
    }
    return value
  },
})

const pointerTracker = ViewPlugin.fromClass(class {
  releaseTimer: ReturnType<typeof setTimeout> | undefined

  constructor(readonly view: EditorView) {
    view.contentDOM.addEventListener('mousedown', this.down, true)
    view.contentDOM.ownerDocument.addEventListener('mouseup', this.up, true)
    view.contentDOM.ownerDocument.defaultView?.addEventListener('blur', this.up)
  }

  down = (e: MouseEvent): void => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || (e.target instanceof Element && e.target.closest('input, button, [contenteditable="false"]')))
      return
    clearTimeout(this.releaseTimer)
    this.view.dispatch({ effects: setPointerSelecting.of(true) })
  }

  up = (): void => {
    if (this.view.state.field(pointerSelecting, false)) {
      // 等 CodeMirror 处理完这次点击的选区后再解冻
      clearTimeout(this.releaseTimer)
      this.releaseTimer = setTimeout(() => this.view.dispatch({ effects: setPointerSelecting.of(false) }), 0)
    }
  }

  destroy(): void {
    clearTimeout(this.releaseTimer)
    this.view.contentDOM.removeEventListener('mousedown', this.down, true)
    this.view.contentDOM.ownerDocument.removeEventListener('mouseup', this.up, true)
    this.view.contentDOM.ownerDocument.defaultView?.removeEventListener('blur', this.up)
  }
})

// ---------------------------------------------------------------------------
// 装饰计算
// ---------------------------------------------------------------------------

const hidden = Decoration.replace({})

function listDepth(node: SyntaxNode): number {
  let depth = 0
  for (let p = node.parent; p; p = p.parent) {
    if (p.name === 'BulletList' || p.name === 'OrderedList')
      depth++
  }
  return Math.max(0, depth - 1)
}

interface BlockRange {
  from: number
  to: number
}

function previewRanges(state: EditorState, block?: BlockRange): Range<Decoration>[] {
  const doc = state.doc
  // Use CodeMirror's incremental parse. Its background worker schedules a new
  // transaction when more of the document has been parsed.
  const tree = syntaxTree(state)
  const config = state.facet(livePreviewConfig)
  const sel = state.selection.ranges
  const decos: Range<Decoration>[] = []
  let toc: TocWidget | undefined
  const alertLines = new Set<number>()

  const selectionInside = (from: number, to: number) => sel.some(r => r.from >= from && r.to <= to)
  // The text-facing edge belongs to the visible content. A caret at the end of
  // a link label or the start of a bold word should keep its visual position.
  const editingMark = (from: number, to: number, opening: boolean) =>
    sel.some(r => r.from >= from && r.to <= to && (!r.empty || (opening ? r.head < to : r.head > from)))
  const selectionInsideLine = (pos: number) => {
    const line = doc.lineAt(pos)
    return selectionInside(line.from, line.to)
  }
  const add = (deco: Decoration, from: number, to = from) => {
    decos.push(deco.range(from, to))
  }
  const hide = (from: number, to: number) => {
    if (to > from)
      decos.push(hidden.range(from, to))
  }
  const hideWrappers = (from: number, contentFrom: number, contentTo: number, to: number) => {
    if (editingMark(from, contentFrom, true) || editingMark(contentTo, to, false) || (contentFrom === contentTo && selectionInside(contentFrom, contentTo)))
      return
    hide(from, contentFrom)
    hide(contentTo, to)
  }
  const lineClass = (from: number, to: number, cls: string) => {
    const first = doc.lineAt(from).number
    const last = doc.lineAt(to).number
    const deco = Decoration.line({ class: cls })
    for (let n = first; n <= last; n++)
      decos.push(deco.range(doc.line(n).from))
  }
  const text = (from: number, to: number) => doc.sliceString(from, to)

  // Front Matter：整体按元数据样式显示，不参与 Markdown 解析
  const fm = frontMatterEnd(state.doc)
  if (fm > (block?.from ?? 0))
    lineClass(block?.from ?? 0, Math.min(fm - 1, block?.to ?? doc.length), 'cm-lp-frontmatter')

  tree.iterate({
    from: block?.from,
    to: block?.to,
    enter: (ref): boolean | void => {
      const { name, from, to } = ref
      if (from < fm && name !== 'Document')
        return to <= fm ? false : undefined
      const node = ref.node
      if ((name === 'QuoteMark' || name === 'Link') && alertLines.has(doc.lineAt(from).from))
        return false

      switch (name) {
        case 'ATXHeading1':
        case 'ATXHeading2':
        case 'ATXHeading3':
        case 'ATXHeading4':
        case 'ATXHeading5':
        case 'ATXHeading6': {
          const level = Number(name.slice(-1))
          lineClass(from, from, `cm-lp-h cm-lp-h${level}`)
          return
        }
        case 'SetextHeading1':
        case 'SetextHeading2': {
          const level = Number(name.slice(-1))
          const lastLine = doc.lineAt(to)
          if (lastLine.from > from)
            lineClass(from, lastLine.from - 1, `cm-lp-h cm-lp-h${level}`)
          if (!selectionInside(lastLine.from, lastLine.to) && lastLine.from > from)
            decos.push(Decoration.replace({ block: true }).range(lastLine.from, lastLine.to))
          return
        }
        case 'HeaderMark': {
          const parent = node.parent
          if (!parent || !parent.name.startsWith('ATXHeading'))
            return
          if (from === parent.from) {
            let end = to
            while (end < parent.to && /[ \t]/.test(text(end, end + 1))) end++
            if (!editingMark(from, end, true))
              hide(from, end)
          }
          else {
            let start = from
            while (start > parent.from && /[ \t]/.test(text(start - 1, start))) start--
            if (!editingMark(start, to, false))
              hide(start, to)
          }
          return
        }
        case 'StrongEmphasis':
        case 'Emphasis':
        case 'Strikethrough':
        case 'InlineCode': {
          const open = node.firstChild
          const close = node.lastChild
          if (open && close) {
            hideWrappers(from, open.to, close.from, to)
            if (name === 'InlineCode' && open.to < close.from && sel.some(r => r.from <= open.to && r.to >= close.from))
              add(Decoration.mark({ class: 'cm-lp-selected-code' }), open.to, close.from)
          }
          return
        }
        case 'InlineMath':
        case 'BlockMath': {
          if (!sel.some(r => r.from <= to && r.to >= from)) {
            const display = name === 'BlockMath'
            const raw = text(from, to).trimEnd()
            const tex = display ? raw.slice(2, -2).trim() : raw.slice(1, -1)
            const widget = new MathWidget(tex, display)
            add(Decoration.replace({ widget, block: display && doc.lineAt(from).from === from }), from, to)
          }
          return false
        }
        case 'Escape': {
          if (!editingMark(from, from + 1, true))
            hide(from, from + 1)
          return
        }
        case 'FootnoteReference':
        case 'FootnoteDefinition': {
          const back = name === 'FootnoteDefinition'
          const end = back ? from + doc.sliceString(from, doc.lineAt(from).to).indexOf(']') + 2 : to
          const note = footnoteAt(state, from)
          if (back)
            lineClass(from, to, 'cm-lp-footnote-definition')
          if (note && !sel.some(r => r.from > from && r.to < end)) {
            const widget = new FootnoteWidget(note.number, note.target, note.text, back)
            add(Decoration.replace({ widget }), from, end)
          }
          return false
        }
        case 'Link': {
          const line = doc.lineAt(from)
          if (to - from === 5 && tocLine.test(line.text)) {
            if (!selectionInsideLine(from)) {
              toc ??= new TocWidget(tocHierarchy(extractOutline(doc.toString())))
              add(Decoration.replace({ widget: toc, block: true }), line.from, line.to)
            }
            return false
          }
          const marks = node.getChildren('LinkMark')
          if (marks.length < 2)
            return
          const target = resolveLink(state, node)
          if (!target && marks.length === 2) {
            add(Decoration.mark({ class: 'cm-lp-link-unresolved', attributes: { title: '未找到引用链接定义' } }), from, to)
            return
          }
          hideWrappers(from, marks[0].to, marks[1].from, to)
          if (marks[1].from > marks[0].to && target) {
            const title = [target.title, target.url, '⌘ + 点击打开'].filter(Boolean).join('\n')
            add(Decoration.mark({ class: 'cm-lp-link', attributes: { 'data-href': target.url, title } }), marks[0].to, marks[1].from)
          }
          return
        }
        case 'Autolink': {
          const url = node.getChild('URL')
          if (!url)
            return
          hideWrappers(from, url.from, url.to, to)
          add(Decoration.mark({ class: 'cm-lp-link', attributes: { 'data-href': text(url.from, url.to) } }), url.from, url.to)
          return false
        }
        case 'URL': {
          const parent = node.parent?.name
          if (parent === 'Link' || parent === 'Image' || parent === 'LinkReference' || parent === 'Autolink')
            return
          add(Decoration.mark({ class: 'cm-lp-link', attributes: { 'data-href': text(from, to) } }), from, to)
          return
        }
        case 'Image': {
          const target = resolveLink(state, node)
          const src = target?.url
          const marks = node.getChildren('LinkMark')
          if (!src || marks.length < 2)
            return false
          const alt = text(marks[0].to, marks[1].from)
          // Only a caret or partial selection inside the source opens it.
          if (sel.some(r => r.from >= from && r.to <= to && r.to > from && r.from < to && (r.from > from || r.to < to))) {
            add(Decoration.mark({ class: 'cm-lp-image-src' }), from, to)
            add(Decoration.widget({ widget: new ImageWidget(src, alt, true, text(from, to), target.title), side: 1 }), to)
          }
          else {
            add(Decoration.replace({ widget: new ImageWidget(src, alt, false, text(from, to), target.title) }), from, to)
          }
          return false
        }
        case 'HorizontalRule': {
          if (!selectionInsideLine(from))
            add(Decoration.replace({ widget: new HrWidget() }), from, to)
          return false
        }
        case 'Blockquote': {
          const first = doc.lineAt(from)
          const marker = alertMarker(first.text)
          if (!marker) {
            lineClass(from, to, 'cm-lp-quote')
            return
          }
          alertLines.add(first.from)
          if (!selectionInsideLine(from))
            add(Decoration.replace({ widget: new AlertWidget(marker.variant) }), from, first.to)
          const deco = Decoration.line({
            class: 'cm-lp-quote cm-lp-alert',
            attributes: { style: `--alert-color:var(--lb-alert-${marker.variant.type}, ${marker.variant.color})` },
          })
          const last = doc.lineAt(to).number
          for (let i = first.number; i <= last; i++)
            add(deco, doc.line(i).from)
          return
        }
        case 'QuoteMark': {
          const end = text(to, to + 1) === ' ' ? to + 1 : to
          if (!editingMark(from, end, true))
            hide(from, end)
          return
        }
        case 'ListMark': {
          const item = node.parent
          const list = item?.parent
          if (!item || !list)
            return
          const markEnd = text(to, to + 1) === ' ' ? to + 1 : to
          if (list.name === 'BulletList') {
            const task = item.getChild('Task')
            const marker = task?.getChild('TaskMarker')
            if (marker) {
              if (!editingMark(from, marker.to, true))
                hide(from, markEnd)
            }
            else if (!editingMark(from, markEnd, true)) {
              add(Decoration.replace({ widget: new BulletWidget(listDepth(item)) }), from, to)
            }
          }
          else {
            add(Decoration.mark({ class: 'cm-lp-ol-mark' }), from, to)
          }
          return
        }
        case 'TaskMarker': {
          const checked = /x/i.test(text(from, to))
          const task = node.parent
          if (!editingMark(from, to, true))
            add(Decoration.replace({ widget: new CheckboxWidget(from, checked, state.readOnly) }), from, to)
          if (checked && task && task.to > to)
            add(Decoration.mark({ class: 'cm-lp-task-done' }), to, task.to)
          return
        }
        case 'FencedCode': {
          const first = doc.lineAt(from)
          const last = doc.lineAt(to)
          const active = selectionInside(first.from, last.to)
          const info = node.getChild('CodeInfo')
          const lang = info ? text(info.from, info.to).trim() : ''
          const marks = node.getChildren('CodeMark')
          const closed = marks.length > 1 && last.number > first.number
          if (!active && closed && lang.toLowerCase() === 'mermaid' && config.renderMermaid) {
            const code = doc.sliceString(first.to + 1, Math.max(first.to + 1, last.from - 1))
            decos.push(Decoration.replace({ widget: new MermaidWidget(code, config.mermaidTheme ?? 'light'), block: true }).range(first.from, last.to))
            return false
          }
          const options = codeOptions(state, from)
          const editOpening = selectionInside(first.from, first.to)
          const editClosing = selectionInside(last.from, last.to)
          for (let n = first.number; n <= last.number; n++) {
            let cls = 'cm-lp-code'
            if (n === first.number)
              cls += ' cm-lp-code-begin'
            if (n === last.number)
              cls += ' cm-lp-code-end'
            // 光标不在代码块里时，围栏行收窄成上下内边距
            if ((n === first.number && !editOpening) || (closed && n === last.number && !editClosing))
              cls += ' cm-lp-fence'
            const numbered = options.numbers && n > first.number && (!closed || n < last.number)
            const attributes = numbered ? { 'data-code-line': String(n - first.number) } : undefined
            decos.push(Decoration.line({ class: cls, attributes }).range(doc.line(n).from))
          }
          const widget = new CodeLangWidget(from, lang.split(/\s/, 1)[0], options, state.readOnly)
          if (editOpening)
            add(Decoration.widget({ widget, side: -1 }), first.from)
          else
            add(Decoration.replace({ widget }), first.from, first.to)
          if (!editClosing && closed && last.to > last.from)
            hide(last.from, last.to)
          return false
        }
        case 'CodeBlock': {
          lineClass(from, to, 'cm-lp-code cm-lp-code-indented')
          return false
        }
        case 'Entity': {
          const entity = renderedEntity(text(from, to))
          if (entity) add(entity, from, to)
          return false
        }
        case 'HTMLTag': {
          const parent = node.parent
          if (parent?.getChild('HTMLTag')?.from === from)
            decos.push(...inlineHtmlRanges(state, parent, config))
          return false
        }
        case 'HTMLBlock': {
          const wrapper = state.field(htmlContainers, false)?.tags.get(from)
          if (wrapper) {
            add(wrapper, from, to)
          }
          else {
            const editable = editableHtmlBlock(state, node, config)
            if (editable) {
              decos.push(...editable)
            }
            else if (insideHtmlSource(sel, from, to)) {
              // Incomplete or non-whitelisted HTML stays directly editable
              // while focused. Its tags remain inert and are hidden only for
              // the duration of this editing state.
              decos.push(...editableHtmlFallback(state, node))
            }
            else {
              const first = doc.lineAt(from)
              const widget = blockHtmlWidget(state, node, config)
              // Keep list and quote prefixes outside the replaced range.
              add(Decoration.replace({ widget, block: first.from === from || !text(first.from, from).trim() }), from, to)
            }
          }
          return false
        }
        case 'Comment':
        case 'CommentBlock':
        case 'ProcessingInstruction':
        case 'ProcessingInstructionBlock': {
          add(htmlTag('syntax'), from, to)
          return false
        }
        case 'LinkReference': {
          lineClass(from, to, 'cm-lp-linkref')
          return false
        }
      }
    },
  })

  return decos
}

export function buildLivePreviewDecorations(state: EditorState): DecorationSet {
  return Decoration.set(previewRanges(state), true)
}

/** A selection can reveal syntax only in a Markdown block that contains it. */
function selectedBlock(state: EditorState, range: SelectionRange): BlockRange | null {
  const top = syntaxTree(state).topNode
  // Include a block that ends or begins exactly at a selection boundary.
  const first = top.childAfter(range.from - 1)
  const last = top.childBefore(range.to + 1)
  if (!first || !last || first.from > range.to || last.to < range.from)
    return null
  return {
    from: state.doc.lineAt(first.from).from,
    to: state.doc.lineAt(last.to).to,
  }
}

export const livePreviewField = StateField.define<DecorationSet>({
  create: state => buildLivePreviewDecorations(state),
  update(deco, tr) {
    if (tr.effects.some(effect => effect.is(toggleCodeOption)))
      return buildLivePreviewDecorations(tr.state)
    const frozen = tr.state.field(pointerSelecting, false)
    if (frozen && !tr.docChanged && !tr.reconfigured)
      return deco
    const previous = tr.startState.field(pointerSelecting, false) ?? tr.startState
    const paragraph = !frozen && previous === tr.startState && proseEdit(tr)
    if (paragraph) {
      return deco.map(tr.changes).update({
        filterFrom: paragraph.from,
        filterTo: paragraph.to,
        filter: from => from < paragraph.from || from > paragraph.to,
        add: previewRanges(tr.state, paragraph),
        sort: true,
      })
    }
    if (tr.docChanged || tr.reconfigured || tr.state.doc !== previous.doc || syntaxTree(tr.state) !== syntaxTree(previous))
      return buildLivePreviewDecorations(tr.state)
    if (!tr.state.selection.eq(previous.selection)) {
      const blocks: BlockRange[] = []
      const ranges = [...previous.selection.ranges, ...tr.state.selection.ranges].sort((a, b) => a.from - b.from)
      for (const range of ranges) {
        const block = selectedBlock(tr.state, range)
        if (!block) continue
        const last = blocks.at(-1)
        if (last && block.from <= last.to)
          last.to = Math.max(last.to, block.to)
        else
          blocks.push(block)
      }
      for (const block of blocks) {
        deco = deco.update({
          filterFrom: block.from,
          filterTo: block.to,
          filter: from => from < block.from || from > block.to,
          add: previewRanges(tr.state, block),
          sort: true,
        })
      }
    }
    return deco
  },
  provide: f => EditorView.decorations.from(f),
})

function deleteAtBoundary(view: EditorView, backward: boolean): boolean {
  if (view.composing)
    return false
  const decorations = view.state.field(livePreviewField)
  const spec = deleteInlineBoundary(view.state, backward, (from, to) => {
    let hiddenOpening = false
    decorations.between(from, to, (start, end, deco) => {
      if (deco === hidden && start === from && end === to)
        hiddenOpening = true
    })
    return hiddenOpening
  }) ?? deleteHtmlBoundary(view.state, decorations, backward)
  if (!spec)
    return false
  view.dispatch({ ...spec, userEvent: backward ? 'delete.backward' : 'delete.forward', scrollIntoView: true })
  return true
}

export function livePreview(): Extension {
  return [
    pointerSelecting,
    pointerTracker,
    Prec.high(keymap.of([
      { key: 'Backspace', run: view => deleteAtBoundary(view, true) },
      { key: 'Delete', run: view => deleteAtBoundary(view, false) },
    ])),
    tableEditing,
    tableMouseSelection,
    inlineSelection(state => state.field(livePreviewField), hidden),
    // Selection changes during a drag must not rebuild the image widget or
    // restart loading. Only the visible preview elements need an outline.
    EditorView.updateListener.of(({ view, state, selectionSet, docChanged, viewportChanged }) => {
      if (!selectionSet && !docChanged && !viewportChanged) return
      const { from, to } = state.selection.main
      for (const image of view.contentDOM.querySelectorAll<HTMLElement>('.cm-image-controls[data-image-length]')) {
        const start = view.posAtDOM(image)
        image.classList.toggle('cm-image-selected', from <= start && start + Number(image.dataset.imageLength) <= to)
      }
    }),
    htmlContainers,
    codeBlockOptions,
    livePreviewField,
    htmlEditing(state => state.field(livePreviewField)),
    EditorView.editorAttributes.of({ class: 'cm-live-preview' }),
  ]
}

/** 找到某位置上的链接地址（实时预览与源码模式都可用，用于 ⌘+点击打开） */
export function linkAt(state: EditorState, pos: number): string | null {
  return linkContextAt(state, pos)?.url ?? null
}
