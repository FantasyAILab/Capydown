import { describe, expect, it } from 'vitest'
import { rankQuickOpen } from '../../src/renderer/src/editor/quick-open'

const file = (path: string) => ({ path: '/work/' + path, name: path.split('/').pop()! })

describe('Quick Open ranking', () => {
  it('excludes misses before limiting results, even for a low-scoring path hit', () => {
    const noise = Array.from({ length: 60 }, (_, i) => file(`draft-${i}.md`))
    const hit = file('quiz/story.md')
    expect(rankQuickOpen([...noise, hit], 'qz', '/work')).toEqual([hit])
    expect(rankQuickOpen([hit], 'work', '/work')).toEqual([])
  })

  it('boosts matching filenames and ranks stronger matches first', () => {
    const name = file('archive/Plan.md')
    const path = file('plan/notes.md')
    const fuzzy = file('plane-anagram.md')
    const weak = file('pool-and.md')
    expect(rankQuickOpen([weak, path, fuzzy, name], 'plan', '/work')).toEqual([name, fuzzy, path, weak])
  })

  it('matches across folder boundaries on Windows', () => {
    const note = { name: '笔记.md', path: 'C:\\docs\\2026\\笔记.md' }
    expect(rankQuickOpen([note], '2026/笔', 'C:\\docs')).toEqual([note])
    expect(rankQuickOpen([note], 'docs', 'C:\\docs')).toEqual([])
  })
})
