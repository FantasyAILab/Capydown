import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type ExportResult, initExportIPCHandlers } from '../../src/main/ipc-export'

type Handler = (event: object, payload: object) => Promise<ExportResult>
const handlers = new Map<string, Handler>()
vi.mock('electron', () => ({
  app: { getPath: () => '/docs' },
  ipcMain: { handle: (name: string, fn: Handler) => handlers.set(name, fn) },
}))
let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'capy-export-'))
  vi.stubEnv('CAPYDOWN_E2E', '1')
  vi.stubEnv('CAPYDOWN_E2E_EXPORT_DIR', dir)
  initExportIPCHandlers()
})
afterEach(async () => {
  vi.unstubAllEnvs()
  handlers.clear()
  await rm(dir, { recursive: true, force: true })
})

it('returns Word degradation warnings alongside a saved document', async () => {
  const result = await handlers.get('export:docx')!({}, { markdown: '~~~mermaid\nbad\n~~~', title: 'note' })
  expect(result).toEqual({ filePath: join(dir, 'note.docx'), warnings: [expect.stringContaining('Mermaid')] })
  expect((await readFile(result.filePath!)).subarray(0, 2).toString()).toBe('PK')
})
