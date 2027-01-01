import * as fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { readDocument, saveConflictCopy, saveDocument } from '../../src/main/document-version'

let dir: string
let file: string
beforeEach(async () => {
  dir = await fs.mkdtemp(join(tmpdir(), 'capydown-document-'))
  file = join(dir, 'notes.MkDn')
  await fs.writeFile(file, 'original')
})
afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }) })

it('returns the baseline of the exact bytes written for the next save', async () => {
  const snapshot = await readDocument(file)
  const saved = await saveDocument(file, '中文\r\n', snapshot.fingerprint)
  expect(saved.ok).toBe(true)
  if (!saved.ok) throw new Error('unexpected conflict')
  expect(await readDocument(file)).toEqual({ content: '中文\r\n', fingerprint: saved.fingerprint })
  expect(await saveDocument(file, '', saved.fingerprint)).toMatchObject({ ok: true })
  expect(await fs.readFile(file, 'utf8')).toBe('')
})

it('detects same-size external edits and requires fresh confirmation after another change', async () => {
  const baseline = await readDocument(file)
  await fs.writeFile(file, 'external')
  const external = await readDocument(file)
  expect(await saveDocument(file, 'local', baseline.fingerprint)).toEqual({
    ok: false, conflict: true, diskContent: 'external', diskFingerprint: external.fingerprint,
  })
  expect(await fs.readFile(file, 'utf8')).toBe('external')
  await fs.writeFile(file, 'changed again')
  expect(await saveDocument(file, 'local', external.fingerprint)).toMatchObject({ conflict: true, diskContent: 'changed again' })
  const confirmed = await readDocument(file)
  expect(await saveDocument(file, 'local', confirmed.fingerprint)).toMatchObject({ ok: true })
  expect(await fs.readFile(file, 'utf8')).toBe('local')
})

it('treats deletion as a conflict and only recreates a still-missing file', async () => {
  const baseline = await readDocument(file)
  await fs.unlink(file)
  expect(await saveDocument(file, 'local', baseline.fingerprint))
    .toEqual({ ok: false, conflict: true, diskContent: null, diskFingerprint: null })
  expect(await saveDocument(file, 'local', null)).toMatchObject({ ok: true })
  expect(await saveDocument(file, 'other', null)).toMatchObject({ conflict: true, diskContent: 'local' })
})

it('creates unique sibling copies preserving the extension and external version', async () => {
  const first = await saveConflictCopy(file, 'one')
  const second = await saveConflictCopy(file, 'two')
  expect(first.path).not.toBe(second.path)
  expect(second.path).toMatch(/\.MkDn$/)
  expect(await fs.readFile(first.path, 'utf8')).toBe('one')
  expect(await readDocument(second.path)).toEqual({ content: 'two', fingerprint: second.fingerprint })
  expect(await fs.readFile(file, 'utf8')).toBe('original')
})

it('preserves permissions and replaces the original inode only after a complete write', async () => {
  if (process.platform !== 'win32') await fs.chmod(file, 0o640)
  // A hard link keeps the old inode observable without locking the target on Windows.
  const original = join(dir, 'before.md')
  await fs.link(file, original)
  await saveDocument(file, 'replacement', (await readDocument(file)).fingerprint)
  expect(await fs.readFile(original, 'utf8')).toBe('original')
  expect(await fs.readFile(file, 'utf8')).toBe('replacement')
  if (process.platform !== 'win32') expect((await fs.stat(file)).mode & 0o777).toBe(0o640)
  expect((await fs.readdir(dir)).sort()).toEqual(['before.md', 'notes.MkDn'])
})

it('cleans up a failed publication without changing the destination', async () => {
  const { atomicWrite } = await import('../../src/main/atomic-write')
  await expect(atomicWrite(file, 'partial', true)).rejects.toMatchObject({ code: 'EEXIST' })
  await expect(atomicWrite(dir + '/.', 'partial')).rejects.toThrow()
  expect(await fs.readFile(file, 'utf8')).toBe('original')
  expect(await fs.readdir(dir)).toHaveLength(1)
})
