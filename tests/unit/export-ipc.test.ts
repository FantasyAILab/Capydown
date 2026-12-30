import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type ExportResult, initExportIPCHandlers } from '../../src/main/ipc-export'

const print = vi.fn()
const printToPDF = vi.fn(async () => Buffer.from('pdf'))
const destroy = vi.fn()
const loadFile = vi.fn(async (path: string) => readFile(path, 'utf8'))
type Handler = (event: object, payload: object) => Promise<ExportResult>
const handlers = new Map<string, Handler>()
vi.mock('electron', () => ({
  BrowserWindow: class {
    webContents = { print, printToPDF, setWindowOpenHandler: vi.fn(), on: vi.fn() }
    loadFile = loadFile
    isDestroyed = () => false
    destroy = destroy
  },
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
  vi.clearAllMocks()
  await rm(dir, { recursive: true, force: true })
})

it('returns Word degradation warnings alongside a saved document', async () => {
  const result = await handlers.get('export:docx')!({}, { markdown: '~~~mermaid\nbad\n~~~', title: 'note' })
  expect(result).toEqual({ filePath: join(dir, 'note.docx'), warnings: [expect.stringContaining('Mermaid')] })
  expect((await readFile(result.filePath!)).subarray(0, 2).toString()).toBe('PK')
})

it.each([[true, '', {}], [false, 'Print job canceled', { canceled: true }], [false, 'offline', { error: 'offline' }]] as const)(
  'handles native print completion (%s, %s) before destroying the print window', async (success, reason, result) => {
    print.mockImplementationOnce((options, callback) => {
      expect(options).toEqual({ silent: false, printBackground: true })
      expect(destroy).not.toHaveBeenCalled()
      callback(success, reason)
    })
    const html = '<p>print me</p>'
    expect(await handlers.get('export:print')!({}, { html })).toEqual(result)
    expect(await loadFile.mock.results[0].value).toBe(html)
    expect(printToPDF).not.toHaveBeenCalled()
    expect(destroy).toHaveBeenCalledOnce()
  },
)

it('passes PDF preferences through IPC and saves the rendered bytes', async () => {
  const options = { paper: 'Legal', margin: 'none', landscape: true }
  const result = await handlers.get('export:pdf')!({}, { html: '<p>pdf</p>', options })
  expect(printToPDF).toHaveBeenCalledWith(expect.objectContaining({
    pageSize: 'Legal', landscape: true, displayHeaderFooter: false,
    margins: { top: 0, left: 0, bottom: 0, right: 0 },
  }))
  expect(await readFile(result.filePath!, 'utf8')).toBe('pdf')
  expect(destroy).toHaveBeenCalledOnce()
})
