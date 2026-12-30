import { withExportWindow } from './window'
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
  return withExportWindow(html, contents => contents.printToPDF(pdfPrintOptions(options)))
}

export function printHtml(html: string): Promise<{ canceled?: boolean }> {
  return withExportWindow(html, contents => new Promise((resolve, reject) => {
    contents.print({ silent: false, printBackground: true }, (success, reason) => {
      if (success) resolve({})
      else if (/cancel/i.test(reason)) resolve({ canceled: true })
      else reject(new Error(reason || '打印失败'))
    })
  }))
}
