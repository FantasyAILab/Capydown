export const articleWidths = { standard: 832, wechat: 390 } as const

export interface PngOptions {
  layout: keyof typeof articleWidths
  scale: 1 | 2 | 3
  /** Maximum output pixels per file. Zero keeps the whole article together. */
  sliceHeight: 0 | 4000 | 6000
}

export function normalizePngOptions(input?: Partial<PngOptions> | null): PngOptions {
  return {
    layout: input?.layout === 'wechat' ? 'wechat' : 'standard',
    scale: input?.scale === 1 || input?.scale === 3 ? input.scale : 2,
    sliceHeight: input?.sliceHeight === 4000 || input?.sliceHeight === 6000 ? input.sliceHeight : 0,
  }
}
