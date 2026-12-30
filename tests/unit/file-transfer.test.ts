import * as fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { transferNode } from '../../src/main/file-transfer'

let root: string
let source: string
let target: string
beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'capydown-test-'))
  source = join(root, 'note.md')
  target = join(root, 'dest', 'note.md')
  await fs.mkdir(join(root, 'dest'))
})
afterEach(async () => { await fs.rm(root, { recursive: true, force: true }) })

describe.each(['move', 'copy'] as const)('%s', (operation) => {
  it('reports conflicts by default and leaves both files intact on abort', async () => {
    await fs.writeFile(source, 'new')
    await fs.writeFile(target, 'old')
    for (const strategy of [undefined, 'abort'] as const) {
      expect(await transferNode(operation, source, target, strategy))
        .toEqual({ ok: false, conflict: true, canReplace: true })
    }
    expect(await fs.readFile(target, 'utf8')).toBe('old')
    expect(await fs.readFile(source, 'utf8')).toBe('new')
  })

  it('keeps both with the first free suffix before the extension', async () => {
    await fs.writeFile(source, 'new')
    await fs.writeFile(target, 'old')
    await fs.writeFile(join(root, 'dest', 'note (1).md'), 'first')
    const path = join(root, 'dest', 'note (2).md')
    expect(await transferNode(operation, source, target, 'keep-both')).toEqual({ ok: true, path })
    expect(await fs.readFile(path, 'utf8')).toBe('new')
    expect(await fs.readFile(target, 'utf8')).toBe('old')
    expect((await fs.readdir(root)).includes('note.md')).toBe(operation === 'copy')
  })

  it('replaces only on explicit request and never replaces itself', async () => {
    await fs.writeFile(source, 'new')
    await fs.writeFile(target, 'old')
    expect(await transferNode(operation, source, source, 'replace')).toMatchObject({ ok: false, canReplace: false })
    expect(await transferNode(operation, source, target, 'replace')).toEqual({ ok: true, path: target })
    expect(await fs.readFile(target, 'utf8')).toBe('new')
    expect((await fs.readdir(root)).includes('note.md')).toBe(operation === 'copy')
  })

  it('keeps dotted folder names and replaces whole trees without merging', async () => {
    await fs.mkdir(source)
    await fs.mkdir(target)
    await fs.writeFile(join(source, 'new'), 'data')
    await fs.writeFile(join(target, 'old'), 'data')
    expect(await transferNode(operation, source, target)).toMatchObject({ ok: false, conflict: true })
    expect(await transferNode('copy', source, target, 'keep-both')).toEqual({ ok: true, path: target + ' (1)' })
    expect(await transferNode(operation, source, target, 'replace')).toEqual({ ok: true, path: target })
    expect(await fs.readdir(target)).toEqual(['new'])
    expect(await fs.readFile(join(target, 'new'), 'utf8')).toBe('data')
  })

  it('refuses self, descendant, symlinked descendant and ancestor replacement', async () => {
    await fs.mkdir(source)
    const sub = join(source, 'sub')
    await fs.mkdir(sub)
    await fs.symlink(sub, target, 'junction')
    for (const path of [source, join(source, 'copy'), join(sub, 'copy'), join(target, 'copy'), root])
      expect(await transferNode(operation, source, path, 'replace')).toMatchObject({ ok: false, conflict: false })
    expect(await fs.readdir(source)).toEqual(['sub'])
  })
})

it('preserves both simultaneous copies to the same target', async () => {
  await fs.writeFile(source, 'a')
  const other = join(root, 'second.md')
  await fs.writeFile(other, 'b')
  const results = await Promise.all([source, other].map(file => transferNode('copy', file, target, 'keep-both')))
  expect(results.every(result => result.ok)).toBe(true)
  const contents = await Promise.all([target, join(root, 'dest', 'note (1).md')].map(file => fs.readFile(file, 'utf8')))
  expect(contents.sort()).toEqual(['a', 'b'])
})
