export const paperSizes = ['A4', 'Letter', 'Legal', 'A5'] as const
export const marginMm = { normal: 20, narrow: 12, wide: 30, none: 0 } as const

export interface PdfOptions {
  paper: typeof paperSizes[number]
  margin: keyof typeof marginMm
  landscape: boolean
  headerFooter: boolean
  pageNumbers: boolean
}

export function normalizePdfOptions(input?: Partial<PdfOptions> | null): PdfOptions {
  const paper = paperSizes.find(size => size === input?.paper) ?? 'A4'
  const margin = input?.margin && typeof input.margin === 'string' && Object.hasOwn(marginMm, input.margin)
    ? input.margin : 'normal'
  const headerFooter = margin !== 'none' && input?.headerFooter !== false
  return {
    paper, margin, landscape: input?.landscape === true,
    headerFooter, pageNumbers: headerFooter && input?.pageNumbers !== false,
  }
}
