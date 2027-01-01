import { parseHTML } from 'linkedom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { EditorView } from '@codemirror/view'
import type { TransactionSpec } from '@codemirror/state'
import { createDocumentState } from '../../src/renderer/src/editor'
import { imageControls, imageSyntax } from '../../src/renderer/src/editor/image-controls'
import { buildLivePreviewDecorations } from '../../src/renderer/src/editor/live-preview'

beforeEach(() => {
  vi.stubGlobal('document', parseHTML('<html><body></body></html>').document)
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

it.each([25, 50, 75, 100] as const)('converts Markdown to %i%% with escaped attributes and title', (width) => {
  const image = { src: 'assets/a.png', alt: 'A & "B"', title: 'Caption' }
  const html = imageSyntax('![A & "B"](assets/a.png "Caption")', width, image)
  expect(html).toBe('<img src="assets/a.png" alt="A &amp; &quot;B&quot;" title="Caption" style="width: ' + width + '%;" />')
  expect(imageSyntax(html, null)).toBe('![A & "B"](assets/a.png "Caption")')
})

it('replaces existing dimensions, retaining unrelated styles and attributes', () => {
  const html = imageSyntax('<img width=90 height="60" src="a.jpg" class="cover" style="border-radius: 4px; WIDTH: 25%; height: 2em">', 75)
  expect(html).toContain('style="border-radius: 4px; width: 75%;"')
  expect(html).toContain('class="cover"')
  expect(html).not.toMatch(/height|width=|25%/)
  expect(imageSyntax(html, null)).toBe('![](a.jpg)')
  expect(imageSyntax(html, null, undefined, true)).toBe('<img src="a.jpg" class="cover" style="border-radius: 4px;" />')
})

it('uses the authored source, escaping Markdown delimiters on reset', () => {
  expect(imageSyntax('<img alt="a]b" src="a b.png" title="x &quot;y&quot;">', null))
    .toBe('![a\\]b](<a b.png> "x \\"y\\"")')
})

it.each([0, 8])('resizes the right widget with cursor at %i', (anchor) => {
  const source = 'prefix ![x](x.png "note")'
  let state = createDocumentState(source).update({ selection: { anchor } }).state
  const view = {
    state, posAtDOM: () => anchor ? source.length : 7, focus: vi.fn(),
    dispatch: (spec: TransactionSpec) => { state = state.update(spec).state },
  } as unknown as EditorView
  buildLivePreviewDecorations(state).between(0, state.doc.length, (_from, _to, deco) => {
    if (deco.spec.widget) document.body.append(deco.spec.widget.toDOM(view))
  })
  const button = document.querySelector<HTMLButtonElement>('button[title="宽度 50%"]')!
  button.click()
  expect(state.sliceDoc()).toBe('prefix <img src="x.png" alt="x" title="note" style="width: 50%;" />')
})

it('previews the resolved image at full size and closes from the backdrop', () => {
  const root = document.createElement('span')
  const img = document.createElement('img')
  img.src = 'data:image/png;base64,AAAA'
  root.append(img)
  document.body.append(root)
  const create = document.createElement.bind(document)
  const showModal = vi.fn()
  vi.spyOn(document, 'createElement').mockImplementation((name) => {
    const el = create(name)
    if (name === 'dialog')
      Object.assign(el, { showModal, close: () => (el as HTMLDialogElement).onclose?.(new Event('close')) })
    return el
  })
  imageControls({ state: createDocumentState('') } as EditorView, root, img, '<img src="a.png">')
  root.querySelector<HTMLButtonElement>('button[title="查看大图"]')!.click()
  expect(showModal).toHaveBeenCalledOnce()
  const modal = document.querySelector('dialog')!
  const full = modal.querySelector('img')!
  expect(full.src).toBe(img.src)
  full.click()
  expect(full.classList.contains('is-original')).toBe(true)
  modal.click()
  expect(document.querySelector('dialog')).toBeNull()
})
