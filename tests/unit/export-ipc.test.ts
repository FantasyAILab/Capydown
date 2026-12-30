import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type ExportResult, initExportIPCHandlers } from '../../src/main/ipc-export'

const client = { attach: vi.fn(), isAttached: () => true, detach: vi.fn(), sendCommand: vi.fn() }
const print = vi.fn()
const printToPDF = vi.fn(async () => Buffer.from('pdf'))
const destroy = vi.fn()
const loadFile = vi.fn(async (path: string) => readFile(path, 'utf8'))
type Handler = (event: object, payload: object) => Promise<ExportResult>
const handlers = new Map<string, Handler>()
vi.mock('electron', () => ({
  BrowserWindow: class {
    webContents = { debugger: client, print, printToPDF, setWindowOpenHandler: vi.fn(), on: vi.fn() }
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

function mockCapture() {
  client.sendCommand.mockImplementation(async (name, params) => {
    if (name === 'Runtime.evaluate') return { result: { value: 2001 } }
    if (name !== 'Page.captureScreenshot') return {}
    const data = Buffer.alloc(24)
    data.write('89504e470d0a1a0a', 'hex')
    data.writeUInt32BE(params.clip.width * 2, 16)
    data.writeUInt32BE(params.clip.height * 2, 20)
    return { data: data.toString('base64') }
  })
}

const pngRequest = { title: 'article', html: '<p>hello</p>', options: { layout: 'wechat', scale: 2, sliceHeight: 4000 } }

it('captures full resolution PNGs only after layout, returning every saved path', async () => {
  mockCapture()
  const paths = [1, 2].map(n => join(dir, `article-${n}.png`))
  const result = await handlers.get('export:png')!({}, pngRequest)
  expect(result).toEqual({ filePath: paths[0], filePaths: paths })
  expect(client.sendCommand).toHaveBeenCalledWith('Emulation.setDeviceMetricsOverride', expect.objectContaining({ width: 390, deviceScaleFactor: 2 }))
  expect(client.sendCommand.mock.calls.slice(-3).map(call => call[0])).toEqual(['Runtime.evaluate', 'Page.captureScreenshot', 'Page.captureScreenshot'])
  expect(client.sendCommand.mock.calls.at(-1)?.[1]).toMatchObject({
    captureBeyondViewport: true, clip: { y: 2000, height: 1, width: 390 },
  })
  expect((await readFile(paths[1])).readUInt32BE(20)).toBe(2)
  expect(client.detach).toHaveBeenCalledOnce()
  expect(destroy).toHaveBeenCalledOnce()
})

it('keeps pre-existing numbered files and removes partial exports on a conflict', async () => {
  mockCapture()
  const path = join(dir, 'article-2.png')
  await writeFile(path, 'original')
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const result = await handlers.get('export:png')!({}, pngRequest)
    expect(result.error).toContain('已存在')
    expect(await readdir(dir)).toEqual(['article-2.png'])
    expect(await readFile(path, 'utf8')).toBe('original')
    expect(destroy).toHaveBeenCalledOnce()
  }
  finally { log.mockRestore() }
})

it('rejects a truncated capture and leaves no files behind', async () => {
  client.sendCommand.mockImplementation(async (name) => {
    if (name === 'Runtime.evaluate') return { result: { value: 10 } }
    return { data: 'AAAA' }
  })
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    const result = await handlers.get('export:png')!({}, pngRequest)
    expect(result.error).toContain('尺寸不完整')
    expect(await readdir(dir)).toEqual([])
    expect(client.detach).toHaveBeenCalledOnce()
    expect(destroy).toHaveBeenCalledOnce()
  }
  finally { log.mockRestore() }
})
