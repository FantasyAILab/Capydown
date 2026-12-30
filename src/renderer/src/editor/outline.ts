import { activeOutlineIndex, type OutlineItem } from './markdown-utils'

export interface OutlineNode extends OutlineItem {
  key: string
  index: number
  depth: number
  children: OutlineNode[]
}

export function outlineTree(items: OutlineItem[]) {
  const roots: OutlineNode[] = []
  const stack: OutlineNode[] = []
  const occurrences = new Map<string, number>()
  items.forEach((item, index) => {
    while (stack.length && stack[stack.length - 1].level >= item.level) stack.pop()
    const parent = stack[stack.length - 1]
    // Stable across edits above a heading, including repeated titles in different sections.
    const path = (parent?.key ?? '') + JSON.stringify([item.level, item.text])
    const ordinal = occurrences.get(path) ?? 0
    occurrences.set(path, ordinal + 1)
    const node: OutlineNode = { ...item, index, key: path + ordinal, children: [], depth: stack.length }
    const siblings = parent?.children ?? roots
    siblings.push(node)
    stack.push(node)
  })
  return roots
}

export function visibleHeadings(roots: OutlineNode[], collapsed: Set<string>) {
  const rows: OutlineNode[] = []
  function visit(node: OutlineNode) {
    rows.push(node)
    if (!collapsed.has(node.key)) node.children.forEach(visit)
  }
  roots.forEach(visit)
  return rows
}

export function toggleHeading(collapsed: Set<string>, key: string) {
  if (!collapsed.delete(key)) collapsed.add(key)
}

// Selection-driven scrolling (including outline jumps and typewriter centering)
// can arrive several frames after a transaction. Explicit gestures always win.
export class OutlineSync {
  private source: 'cursor' | 'scroll' = 'cursor'
  private cursorUntil = 0

  cursor(now = performance.now()) {
    this.source = 'cursor'
    this.cursorUntil = now + 160
  }

  scroll(userGesture = false, now = performance.now()) {
    if (userGesture || now >= this.cursorUntil) this.source = 'scroll'
  }

  resolve(outline: OutlineItem[], editor: { cursorLine: () => number, topVisibleLine: () => number }) {
    return activeOutlineIndex(outline, this.source === 'scroll' ? editor.topVisibleLine() : editor.cursorLine())
  }
}
