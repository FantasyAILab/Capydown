import { describe, expect, it, vi } from 'vitest'
import { createDocumentState } from '../../src/renderer/src/editor'
import { droppedLink, dropInsertion, openDroppedMarkdown, planFileDrop } from '../../src/renderer/src/editor/file-drop'

const context = { document: '/notes/chapter/main.md', workspace: '/notes', readOnly: false, treeNode: () => null }

function transfer(paths: string[], custom: Record<string, string> = {}) {
  const files = paths.map(path => ({ path, name: path.split('/').at(-1), type: '' }))
  return {
    files,
    items: files.map(file => ({ kind: 'file', getAsFile: () => file })),
    getData: (key: string) => custom[key] ?? '',
  } as unknown as DataTransfer
}

describe('editor file drops', () => {
  it('opens all supported Markdown paths in order after saving, even from an empty editor', async () => {
    const paths = ['md', 'MARKDOWN', 'mdown', 'mkd', 'mkdn'].map(ext => '/other/file.' + ext)
    const plan = planFileDrop(transfer(paths), { ...context, readOnly: true })!
    expect(plan.markdown).toEqual(paths)
    const calls: string[] = []
    await openDroppedMarkdown(plan.markdown, async () => { calls.push('save'); return true }, async file => { calls.push(file) })
    expect(calls).toEqual(paths.flatMap(file => ['save', file]))
    const open = vi.fn()
    await openDroppedMarkdown(paths, async () => false, open)
    expect(open).not.toHaveBeenCalled()
  })

  it('keeps images separate and inserts links at the pointer without replacing a selection', () => {
    const data = transfer(['/notes/pic.png', '/notes/chapter/files/a (1).pdf', '/notes/other/b#2.docx'])
    const plan = planFileDrop(data, context)!
    expect(plan.images).toEqual([data.files[0]])
    expect(plan.links).toEqual(['[a (1).pdf](files/a%20%281%29.pdf)', '[b#2.docx](../other/b%232.docx)'])
    const state = createDocumentState('ab\r\ncd').update({ selection: { anchor: 0, head: 2 } }).state
    const result = state.update(dropInsertion(state, 4, plan.links))
    expect(result.state.sliceDoc()).toBe('ab\r\nc' + plan.links.join('\r\n') + 'd')
    expect(result.state.selection.main.head).toBe(result.state.doc.length - 1)
    expect(result.isUserEvent('input.drop')).toBe(true)
  })

  it('uses safe file URLs outside the workspace and relative links on Windows', () => {
    expect(droppedLink('/notes2/[x].zip', context.document, context.workspace)).toBe('[\\[x\\].zip](file:///notes2/%5Bx%5D.zip)')
    expect(droppedLink('D:\\My Files\\a.zip', 'C:\\ws\\a.md', 'C:\\ws')).toBe('[a.zip](file:///D:/My%20Files/a.zip)')
    expect(droppedLink('C:\\WS\\x.pdf', 'c:\\ws\\sub\\a.md', 'C:\\ws')).toBe('[x.pdf](../x.pdf)')
    expect(droppedLink('/docs/a.pdf', '/docs/a.md', '')).toBe('[a.pdf](a.pdf)')
  })

  it('captures folder handles during the drop without treating directories as attachments', async () => {
    const data = transfer(['/notes/photos'])
    const handle = { kind: 'directory' }
    Object.assign(data.items[0], { webkitGetAsEntry: () => ({ isDirectory: true }), getAsFileSystemHandle: async () => handle })
    const plan = planFileDrop(data, context)!
    expect(plan.links).toEqual([])
    expect(plan.folderPaths).toEqual(['/notes/photos'])
    await expect(plan.folders[0]).resolves.toBe(handle)
    Object.assign(data.items[0], { getAsFileSystemHandle: () => { throw new Error('denied') } })
    expect(planFileDrop(data, context)).toBeNull()
  })

  it('declines plain text, pathless files, read-only edits and unknown sidebar nodes', () => {
    expect(planFileDrop(transfer([], { 'text/plain': 'hello' }), context)).toBeNull()
    expect(planFileDrop(transfer(['file.zip']), context)).toBeNull()
    expect(planFileDrop(transfer(['/notes/a.pdf']), { ...context, readOnly: true })).toBeNull()
    const data = transfer([], { nodeId: '1', nodePath: '/notes/files', nodeType: 'folder' })
    expect(planFileDrop(data, context)).toBeNull()
    expect(planFileDrop(data, { ...context, treeNode: () => ({ id: '1', type: 'folder' }) })?.links).toEqual(['[files](../files)'])
  })
})
