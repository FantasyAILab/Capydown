import * as fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { openFileDialog, saveAsDialog } from '../../src/main/file-dialogs'
import { readDocument } from '../../src/main/document-version'
import { MARKDOWN_EXTENSIONS } from '../../src/shared/file-types'

let dir: string
const request = { filePath: '', content: '# New: title\n你好', fingerprint: null }
beforeEach(async () => { dir = await fs.mkdtemp(join(tmpdir(), 'capy-dialog-')) })
afterEach(async () => { await fs.rm(dir, { recursive: true, force: true }) })

it('returns cancellation without reading or creating anything', async () => {
  expect(await openFileDialog(async () => ({ canceled: true, filePaths: [] }))).toEqual({ canceled: true })
  expect(await saveAsDialog(request, async () => ({ canceled: true, filePath: '' }))).toEqual({ canceled: true })
  expect(await fs.readdir(dir)).toEqual([])
})

it.each(['txt', 'MARKDOWN', 'md'])('opens a .%s file with the fingerprint of the exact disk bytes', async (ext) => {
  const filePath = join(dir, 'note.' + ext)
  await fs.writeFile(filePath, '你好\r\n')
  const result = await openFileDialog(async options => {
    expect(options.filters?.[0].extensions).toEqual([...MARKDOWN_EXTENSIONS, 'txt'])
    return { canceled: false, filePaths: [filePath] }
  })
  expect(result).toEqual({ canceled: false, filePath, ...await readDocument(filePath) })
})

it('reports unreadable or unsupported selections', async () => {
  for (const name of ['missing.md', 'image.png']) {
    expect(await openFileDialog(async () => ({ canceled: false, filePaths: [join(dir, name)] })))
      .toMatchObject({ canceled: false, error: expect.any(String) })
  }
})

it('suggests a safe heading, writes atomically and returns the new fingerprint', async () => {
  const filePath = join(dir, 'target.markdown')
  await fs.writeFile(filePath, 'previous')
  const result = await saveAsDialog(request, async options => {
    expect(options.defaultPath).toBe('New- title.md')
    return { canceled: false, filePath }
  })
  expect(result).toEqual({ canceled: false, filePath, fingerprint: (await readDocument(filePath)).fingerprint })
  expect(await fs.readFile(filePath, 'utf8')).toBe(request.content)
  expect(await fs.readdir(dir)).toEqual(['target.markdown'])
})

it('never silently replaces a suffixed file or an externally edited original', async () => {
  const filePath = join(dir, 'existing.md')
  await fs.writeFile(filePath, 'external')
  for (const chosen of [filePath, filePath.slice(0, -3)]) {
    const result = await saveAsDialog({ ...request, filePath, fingerprint: 'stale' }, async options => {
      expect(options.defaultPath).toBe(filePath)
      return { canceled: false, filePath: chosen }
    })
    expect(result).toMatchObject({ canceled: false, error: expect.any(String) })
    expect(await fs.readFile(filePath, 'utf8')).toBe('external')
  }
  const chosen = join(dir, 'new')
  expect(await saveAsDialog(request, async () => ({ canceled: false, filePath: chosen })))
    .toMatchObject({ filePath: chosen + '.md' })
})
