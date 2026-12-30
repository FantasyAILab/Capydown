import { expect, it, vi } from 'vitest'
import { pdfPrintOptions } from '../../src/main/export/pdf'
import { normalizePdfOptions, type PdfOptions } from '../../src/shared/pdf-options'
import { COMMAND_MAP } from '../../src/shared/commands'

vi.mock('electron', () => ({}))

it('assigns Print its native shortcut and keeps Quick Open available', () => {
  expect(COMMAND_MAP['file.print'].accelerator).toBe('CmdOrCtrl+P')
  expect(COMMAND_MAP['file.print'].palette).not.toBe(false)
  expect(COMMAND_MAP['file.quickOpen'].accelerator).toBe('CmdOrCtrl+Shift+O')
})

it('normalizes corrupt settings without accepting inherited margin names', () => {
  const invalid = { paper: 'Roll', margin: 'constructor', landscape: 'true', pageNumbers: 0 } as unknown as PdfOptions
  expect(normalizePdfOptions(invalid)).toEqual({
    paper: 'A4', margin: 'normal', landscape: false, headerFooter: true, pageNumbers: true,
  })
  expect(normalizePdfOptions(null)).toEqual(normalizePdfOptions())
})

it.each(['A4', 'Letter', 'Legal', 'A5'] as const)('prints %s in landscape with custom margins in inches', (paper) => {
  const options = pdfPrintOptions({ paper, landscape: true, margin: 'wide' })
  expect(options.pageSize).toBe(paper)
  expect(options.landscape).toBe(true)
  expect(options.margins?.left).toBeCloseTo(30 / 25.4)
  expect(options.footerTemplate).toMatch(/pageNumber.* \/ .*totalPages/)
})

it('can hide numbers alone or disable headers and footers together', () => {
  const options = pdfPrintOptions({ margin: 'narrow', pageNumbers: false })
  expect(options.headerTemplate).toContain('title')
  expect(options.footerTemplate).not.toContain('pageNumber')
  expect(options.margins?.bottom).toBeCloseTo(12 / 25.4)
  for (const input of [{ headerFooter: false }, { margin: 'none' }] as const) {
    expect(pdfPrintOptions(input).displayHeaderFooter).toBe(false)
    expect(pdfPrintOptions(input).footerTemplate).not.toContain('pageNumber')
  }
})
