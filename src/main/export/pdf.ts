import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { BrowserWindow } from 'electron'
import { marginMm, normalizePdfOptions, type PdfOptions } from '../../shared/pdf-options'

export function pdfPrintOptions(input?: Partial<PdfOptions>): Electron.PrintToPDFOptions {
  const options = normalizePdfOptions(input)
  const margin = marginMm[options.margin] / 25.4 // printToPDF takes inches
  const style = 'width:100%;font:8px sans-serif;color:#777;text-align:center'
  return {
    pageSize: options.paper,
    landscape: options.landscape,
    printBackground: true,
    displayHeaderFooter: options.headerFooter,
    headerTemplate: options.headerFooter ? `<div style="${style}"><span class="title"></span></div>` : '<div></div>',
    footerTemplate: options.pageNumbers
      ? `<div style="${style}"><span class="pageNumber"></span> / <span class="totalPages"></span></div>`
      : '<div></div>',
    margins: { top: margin, bottom: margin, left: margin, right: margin },
  }
}

export function renderHtmlToPdf(html: string, options?: PdfOptions): Promise<Buffer> {
  return withPrintWindow(html, contents => contents.printToPDF(pdfPrintOptions(options)))
}

export function printHtml(html: string): Promise<{ canceled?: boolean }> {
  return withPrintWindow(html, contents => new Promise((resolve, reject) => {
    contents.print({ silent: false, printBackground: true }, (success, reason) => {
      if (success) resolve({})
      else if (/cancel/i.test(reason)) resolve({ canceled: true })
      else reject(new Error(reason || '打印失败'))
    })
  }))
}

// Keep the hidden window alive until the native dialog or PDF job finishes.
// Use a temporary file because embedded images can exceed the data URL limit.
async function withPrintWindow<T>(html: string, run: (contents: Electron.WebContents) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'capydown-pdf-'))
  const file = join(dir, 'export.html')
  const win = new BrowserWindow({
    show: false,
    width: 900,
    height: 1200,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: false,
      webSecurity: true,
      spellcheck: false,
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
