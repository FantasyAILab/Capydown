import * as fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createRecoveryStore } from '../../src/main/recovery'

let dir: string
beforeEach(async () => { dir = await fs.mkdtemp(join(tmpdir(), 'capy-recovery-')) })
afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }) })

it('retains the newest history per path and globally across restarts', async () => {
  const store = createRecoveryStore(dir, 2, 3)
  await Promise.all(['one', 'two', 'three'].map(text => store.record('a', text, text, 'saved')))
  const history = await store.list('a')
  expect(history).toHaveLength(2)
  expect(await store.read('a', history[0].id)).toMatchObject({ content: 'three' })
  await store.record('b', 'B', 'base', 'draft')
  await store.record('c', 'C', 'base', 'draft')
  expect(await createRecoveryStore(dir).list('a')).toEqual([history[0]])
  expect(await fs.readdir(dir)).toHaveLength(3)
})

it('replaces dirty checkpoints, scopes reads and deletion, and retires a saved draft', async () => {
  const store = createRecoveryStore(dir)
  await store.record('a', 'draft', 'base', 'draft')
  await store.record('a', '', 'base', 'draft')
  const entries = await store.list('a')
  expect(entries).toHaveLength(1)
  const { id } = entries[0]
  expect(await store.read('a', id)).toMatchObject({ content: '', baseline: 'base' })
  await expect(store.read('b', id)).rejects.toThrow()
  await expect(store.discard('a', '../other')).rejects.toThrow()
  await store.record('a', '', 'new', 'saved')
  const [saved] = await store.list('a')
  expect(saved.kind).toBe('saved')
  await store.discard('a', saved.id)
  expect(await store.list('a')).toEqual([])
})

it('caps aggregate bytes and refuses an oversized entry without losing earlier drafts', async () => {
  const store = createRecoveryStore(dir, 5, 10, 500)
  for (const path of ['a', 'b']) await store.record(path, 'x'.repeat(200), 'base', 'draft')
  await expect(store.record('c', 'x'.repeat(500), 'base', 'draft')).rejects.toThrow()
  expect(await store.list('a')).toEqual([])
  expect(await store.list('b')).toHaveLength(1)
})

it('retains the pre-edit original once, and captures external changes before overwrite', async () => {
  const store = createRecoveryStore(dir)
  const first = { content: '最初', fingerprint: 'first' }
  await store.rememberPrevious('a', first)
  await store.rememberPrevious('a', first)
  await store.record('a', '修改', 'second', 'saved')
  await store.rememberPrevious('a', { content: '外部修改', fingerprint: 'third' })
  const saved = await store.list('a')
  const versions = await Promise.all(saved.map(entry => store.read('a', entry.id)))
  expect(versions.map(version => version.content)).toEqual(['外部修改', '修改', '最初'])
})
