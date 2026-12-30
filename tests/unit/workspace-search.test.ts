import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Text } from '@codemirror/state'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { searchWorkspace } from '../../src/main/workspace-search'
import { workspaceSelection } from '../../src/renderer/src/editor/workspace-match'

let root: string
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'capy-search-')) })
afterEach(async () => { await rm(root, { recursive: true, force: true }) })

describe('workspace search', () => {
  it('groups matches and skips hidden, dependency, binary, symlink and non-Markdown files', async () => {
    for (const dir of ['chapters', 'node_modules', '.git', '.private']) {
      await mkdir(join(root, dir))
      await writeFile(join(root, dir, 'title.MARKDOWN'), 'Needle')
    }
    await symlink(join(root, 'chapters'), join(root, 'alias'), 'junction')
    for (const name of ['.hidden.md', 'other.txt', 'a.mkdn'])
      await writeFile(join(root, name), 'intro\r\n🙂 needle Needle')
    await writeFile(join(root, 'binary.md'), 'needle\0')
    const { files } = await searchWorkspace(root, { text: 'needle' })
    expect(files.map(f => f.relativePath)).toEqual(['a.mkdn', join('chapters', 'title.MARKDOWN')])
    expect(files[0].matches).toMatchObject([
      { line: 2, column: 4, before: '🙂 ', hit: 'needle', after: ' Needle' },
      { line: 2, column: 11, length: 6, hit: 'Needle' },
    ])
    const match = files[0].matches[1]
    expect(workspaceSelection(Text.of(['intro', '🙂 needle Needle']), match)).toEqual({ anchor: 16, head: 22 })
    expect(workspaceSelection(Text.of(['intro']), match)).toBeNull()
    expect(workspaceSelection(Text.of(['intro', '🙂 needle edited']), match)).toBeNull()
  })

  it('escapes literals, supports flags and ignores empty and zero-width hits', async () => {
    await writeFile(join(root, 'test.md'), 'a.b axb A.b ba.b a.b中')
    expect((await searchWorkspace(root, { text: 'a.b' })).files[0].matches).toHaveLength(4)
    const flags = { text: 'a.b', caseSensitive: true, wholeWord: true }
    expect((await searchWorkspace(root, flags)).files[0].matches).toHaveLength(1)
    expect((await searchWorkspace(root, { ...flags, regex: true })).files[0].matches).toHaveLength(2)
    for (const text of ['', ' ', '^', '(?=a)'])
      expect((await searchWorkspace(root, { text, regex: true })).files).toEqual([])
    await expect(searchWorkspace(root, { text: '[', regex: true })).rejects.toThrow(SyntaxError)
  })

  it('limits matches and context without shifting the selection', async () => {
    const line = 'x'.repeat(900) + 'hi '.repeat(501)
    await writeFile(join(root, 'long.mdown'), line)
    const result = await searchWorkspace(root, { text: 'hi' })
    expect(result.truncated).toBe(true)
    expect(result.files[0].matches).toHaveLength(500)
    const first = result.files[0].matches[0]
    expect(first.before.length + first.after.length).toBeLessThan(120)
    expect(workspaceSelection(Text.of([line]), first)).toEqual({ anchor: 900, head: 902 })
  })
})
