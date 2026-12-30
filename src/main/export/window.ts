import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { BrowserWindow } from 'electron'

// Keep the hidden window alive until printing or image capture finishes.
// Use a temporary file because embedded images can exceed the data URL limit.
export async function withExportWindow<T>(html: string, run: (contents: Electron.WebContents) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'capydown-export-'))
  const file = join(dir, 'export.html')
  const win = new BrowserWindow({
    show: false,
    width: 900,
    height: 1200,
    backgroundColor: '#ffffff',
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: false,
      webSecurity: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  })
  // 导出页里的链接不允许导航或开新窗口
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', e => e.preventDefault())
  try {
    await writeFile(file, html, 'utf-8')
    await win.loadFile(file)
    return await run(win.webContents)
  }
  finally {
    if (!win.isDestroyed())
      win.destroy()
    await rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}
