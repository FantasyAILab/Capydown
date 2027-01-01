import { EditorSelection, type EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { describe, expect, it } from 'vitest'
import { createDocumentState } from '../../src/renderer/src/editor'
import { formatInlineSelection, formatScope } from '../../src/renderer/src/editor/selection-format'
import { selectedCellRange } from '../../src/renderer/src/editor/table-editing'
import { setTableCellSelection } from '../../src/renderer/src/editor/table-commands'

function drag(doc: string, anchor: number, head: number) {
  return createDocumentState(doc).update({ selection: { anchor, head }, userEvent: 'select.pointer' }).state
}

function selected(state: EditorState) {
  const { from, to } = state.selection.main
  return state.doc.sliceString(from, to)
}

function replace(state: EditorState, insert: string) {
  return state.update(state.replaceSelection(insert), { userEvent: insert ? 'input.type' : 'delete.selection' }).state
}

const grid = '| 名称 | 备注 |\n| ---- | --- |\n| 苹果 | 水果 |'
const html = '<table>\n<tr><td>苹果</td><td>水果</td></tr>\n</table>'
const image = '![图片](a.png "图注")'

describe('mixed live preview selection', () => {
  it.each([grid, html])('includes the whole rendered grid in either direction (%s)', (table) => {
    const doc = '前文\n\n' + table + '\n\n后文'
    const mid = doc.indexOf('苹果') + 1
    for (const [anchor, head] of [[1, mid], [mid, 1]]) {
      const state = drag(doc, anchor, head)
      expect(selected(state)).toBe('文\n\n' + table)
      expect(state.selection.main.head < state.selection.main.anchor).toBe(head < anchor)
      expect(replace(state, '言').sliceDoc()).toBe('前言\n\n后文')
    }
    for (const [anchor, head] of [[doc.length - 1, mid], [mid, doc.length - 1]]) {
      const state = drag(doc, anchor, head)
      expect(selected(state)).toBe(table + '\n\n后')
      expect(replace(state, '正').sliceDoc()).toBe('前文\n\n正文')
    }
    expect(selected(drag(doc, mid, mid + 1))).toBe('果')
    expect(selected(drag(doc, 0, 2))).toBe('前文')
  })

  it('paints each complete table in a larger selection, without selecting adjacent paragraphs', () => {
    const doc = '前\n\n' + grid + '\n\n正文\n\n' + grid + '\n\n后'
    const state = drag(doc, 0, doc.length)
    const lines: number[] = []
    for (const provider of state.facet(EditorView.decorations)) {
      const decorations = typeof provider === 'function' ? provider({ state } as EditorView) : provider
      decorations.between(0, doc.length, (pos, _end, deco) => {
        if (deco.spec.class === 'cm-lp-table-selected') lines.push(state.doc.lineAt(pos).number)
      })
    }
    expect(lines).toEqual([3, 4, 5, 9, 10, 11])
  })

  it.each(['**加粗**', '*加粗*', '~~加粗~~', '`加粗`', '[加粗](url)', '[**加粗**](url)'])('selects and replaces just the rendered text of %s', (span) => {
    const doc = '前 ' + span + ' 后'
    const start = doc.indexOf('加粗')
    for (const [a, b] of [[2, start + 2], [start, 2 + span.length], [2 + span.length, 2]]) {
      const state = drag(doc, a, b)
      expect(selected(state)).toBe('加粗')
      expect(replace(state, '新词').sliceDoc()).toBe(doc.replace('加粗', '新词'))
    }
  })

  it('repairs partial wrappers on both sides of replacement, paste and deletion', () => {
    const doc = '前 **好天气** 和 [链接](example.org) 后'
    const state = drag(doc, doc.indexOf('接'), doc.indexOf('天'))
    expect(replace(state, '。').sliceDoc()).toBe('前 **好**。[接](example.org) 后')
    expect(replace(state, '').sliceDoc()).toBe('前 **好**[接](example.org) 后')
    const pasted = state.update(state.replaceSelection('新'), { userEvent: 'input.paste' }).state
    expect(pasted.sliceDoc()).toBe('前 **好**新[接](example.org) 后')
    expect(pasted.selection.main.head).toBe('前 **好**新'.length)
  })

  it('keeps image objects intact and preserves CRLF, pipes and selection direction across formatting', () => {
    const doc = ['前文', '', grid, '', image, '', '后文'].join('\n')
    const initial = drag(doc.replaceAll('\n', '\r\n'), doc.length, 0)
    expect(formatScope(initial)).toMatchObject({ block: false, link: false })
    const bold = initial.update(formatInlineSelection(initial, '**')).state
    expect(bold.sliceDoc()).toBe(doc.replace(/前文|名称|备注|苹果|水果|后文/g, '**$&**').replaceAll('\n', '\r\n'))
    expect(bold.selection.main.head).toBe(0)
    expect(bold.update(formatInlineSelection(bold, '**')).state.sliceDoc()).toBe(initial.sliceDoc())
    const object = drag(doc, doc.indexOf(image), doc.indexOf(image) + image.length)
    expect(formatScope(object).object).toBe(true)
    expect(object.update(formatInlineSelection(object, '*')).state.sliceDoc()).toBe(doc)
    expect(replace(object, '图注').sliceDoc()).toBe(doc.replace(image, '图注'))
  })

  it('formats only the rectangular selection and keeps it selected for a second toggle', () => {
    const anchor = { tableFrom: 0, row: 0, column: 1, pos: grid.indexOf('备注') }
    const head = { tableFrom: 0, row: 1, column: 1, pos: grid.indexOf('水果') }
    const state = createDocumentState(grid).update({
      effects: setTableCellSelection.of({ anchor, head }), selection: EditorSelection.cursor(head.pos),
    }).state
    const bold = state.update(formatInlineSelection(state, '**')).state
    expect(bold.sliceDoc()).toBe(grid.replace(/备注|水果/g, '**$&**'))
    expect(selectedCellRange(bold)).toMatchObject({ top: 0, bottom: 1, left: 1, right: 1 })
    expect(bold.update(formatInlineSelection(bold, '**')).state.sliceDoc()).toBe(grid)
  })
})

it('typing into a rectangle replaces its cells without changing neighboring columns or delimiters', () => {
  const anchor = { tableFrom: 0, row: 0, column: 1, pos: grid.indexOf('备注') }
  const head = { tableFrom: 0, row: 1, column: 1, pos: grid.indexOf('水果') }
  const state = createDocumentState(grid).update({
    effects: setTableCellSelection.of({ anchor, head }), selection: EditorSelection.cursor(head.pos),
  }).state
  const result = replace(state, '新|词')
  expect(result.sliceDoc()).toBe(grid.replace('备注', '').replace('水果', '新\\|词'))
  expect(result.selection.main.head).toBe(result.sliceDoc().indexOf('词') + 1)
  expect(selectedCellRange(result)).toBeNull()
})

it('keeps a resized HTML image as an image when copying a mixed selection', () => {
  const source = '前文 <img src="pic.png" alt="图" style="width: 50%;" /> 后文'
  const state = drag(source, 0, source.length)
  const copied = state.facet(EditorView.clipboardOutputFilter).reduce((text, filter) => filter(text, state), source)
  expect(copied).toBe(source)
})

it('leaves partial source ranges alone for search and programmatic selections', () => {
  const source = '前言\n\n' + grid
  const selection = EditorSelection.range(1, source.indexOf('水果') + 1)
  const state = createDocumentState(source).update({ selection }).state
  expect(state.selection.main.eq(selection)).toBe(true)
})

it('respects list markers, headings and escaped pipes when formatting a multi-line range', () => {
  const source = '# 标题\n\n- 清单\n\n' + grid.replace('水果', '水果\\|蔬菜')
  const state = drag(source, source.length, 0)
  const formatted = state.update(formatInlineSelection(state, '~~')).state
  expect(formatted.sliceDoc()).toBe('# ~~标题~~\n\n- ~~清单~~\n\n| ~~名称~~ | ~~备注~~ |\n| ---- | --- |\n| ~~苹果~~ | ~~水果\\|蔬菜~~ |')
  expect(formatted.update(formatInlineSelection(formatted, '~~')).state.sliceDoc()).toBe(source)
})

it.each([['**', 'strong'], ['*', 'em'], ['~~', 'del'], ['`', 'code']])('formats a caption inside an HTML table with %s', (marker, tag) => {
  const img = '<img src="screen.png" alt="概览" />'
  const source = '<table>\n<tr><td>' + img + '<br/><sub><b>概览</b>：运行产物</sub></td></tr>\n</table>'
  const start = source.indexOf('运行产物')
  const state = drag(source, start + 4, start)
  const styled = state.update(formatInlineSelection(state, marker)).state
  expect(styled.sliceDoc()).toBe(source.replace('运行产物', '<' + tag + '>运行产物</' + tag + '>'))
  expect(styled.selection.main.head).toBeLessThan(styled.selection.main.anchor)
  expect(styled.update(formatInlineSelection(styled, marker)).state.sliceDoc()).toBe(source)
  const picture = drag(source, source.indexOf(img), source.indexOf(img) + img.length)
  expect(formatScope(picture).object).toBe(true)
  expect(picture.update(formatInlineSelection(picture, marker)).state.sliceDoc()).toBe(source)
})

it('formats visible runs separately across HTML cells', () => {
  const state = drag(html, html.indexOf('苹果'), html.indexOf('水果') + 2)
  const styled = state.update(formatInlineSelection(state, '**')).state
  expect(styled.sliceDoc()).toBe(html.replace(/苹果|水果/g, '<strong>$&</strong>'))
  expect(styled.update(formatInlineSelection(styled, '**')).state.sliceDoc()).toBe(html)
})
