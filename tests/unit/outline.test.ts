import { describe, expect, it } from 'vitest'
import { extractOutline } from '../../src/renderer/src/editor/markdown-utils'
import { OutlineSync, outlineTree, toggleHeading, visibleHeadings } from '../../src/renderer/src/editor/outline'

const text = 'intro\n# A\n### Child\n#### Note\n## Child\n# A\n## Child'
const outline = extractOutline(text)

describe('collapsible outline', () => {
  it('handles level gaps, duplicate names, nested collapse and edits above the branch', () => {
    const roots = outlineTree(outline)
    const collapsed = new Set<string>()
    const visible = () => visibleHeadings(roots, collapsed).map(n => n.index)
    expect(roots.map(n => n.index)).toEqual([0, 4])
    expect(roots[0].children.map(n => n.index)).toEqual([1, 3])
    expect(new Set(visibleHeadings(roots, collapsed).map(n => n.key)).size).toBe(6)
    toggleHeading(collapsed, roots[0].children[0].key)
    expect(visible()).toEqual([0, 1, 3, 4, 5])
    toggleHeading(collapsed, roots[0].key)
    expect(visible()).toEqual([0, 4, 5])
    const updated = outlineTree(extractOutline('another paragraph\n' + text))
    expect(visibleHeadings(updated, collapsed).map(n => n.line)).toEqual([2, 6, 7])
    toggleHeading(collapsed, roots[0].key)
    expect(visible()).toEqual([0, 1, 3, 4, 5])
    collapsed.clear()
    expect(visible()).toHaveLength(6)
  })

  it('keeps jumps on the cursor section and follows manual scrolling even with focus', () => {
    const sync = new OutlineSync()
    const editor = { cursorLine: () => 6, topVisibleLine: () => 2 }
    sync.cursor(0)
    sync.scroll(false, 25)
    expect(sync.resolve(outline, editor)).toBe(5)
    sync.scroll(true, 26)
    expect(sync.resolve(outline, editor)).toBe(1)
    expect(sync.resolve(extractOutline(text), editor)).toBe(1)
    sync.cursor(30)
    expect(sync.resolve(outline, editor)).toBe(5)
    sync.scroll(false, 500)
    expect(sync.resolve(outline, { ...editor, topVisibleLine: () => 0 })).toBe(-1)
    expect(sync.resolve([], editor)).toBe(-1)
  })
})
