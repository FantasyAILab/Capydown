import { describe, expect, it } from 'vitest'
import { ChangeSet } from '@codemirror/state'
import { parseDictation, trackDictation } from '../../src/renderer/src/editor/dictation'

describe('dictation', () => {
  it('tracks consecutive insertions and IME replacements without surrounding text', () => {
    const start = { from: 3, to: 3 }
    const first = trackDictation(start, ChangeSet.of({ from: 3, insert: 'jin' }, 6))!
    expect(first).toEqual({ from: 3, to: 6 })
    const next = trackDictation(first, ChangeSet.of({ from: 3, to: 6, insert: '今天' }, 9))!
    expect(next).toEqual({ from: 3, to: 5 })
    expect(trackDictation(next, ChangeSet.of({ from: 5, insert: '。' }, 8))).toEqual({ from: 3, to: 6 })
  })

  it('ends the session on changes crossing either boundary or elsewhere', () => {
    for (const [from, to] of [[1, 1], [2, 4], [4, 7], [8, 8]])
      expect(trackDictation({ from: 3, to: 6 }, ChangeSet.of({ from, to, insert: 'x' }, 9))).toBeNull()
  })

  it('unwraps markdown but keeps internal code blocks and rejects empty replies', () => {
    expect(parseDictation('```markdown\n- [ ] 发布\n```')).toBe('- [ ] 发布')
    expect(parseDictation('```js\nrun()\n```')).toBe('```js\nrun()\n```')
    expect(() => parseDictation('   ')).toThrow()
  })
})
