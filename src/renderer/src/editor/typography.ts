export const editorFonts = {
  theme: { label: '跟随主题', value: '' },
  sans: { label: '无衬线', value: 'var(--lb-ui-font)' },
  serif: { label: '衬线', value: 'Georgia, "Songti SC", "Noto Serif CJK SC", serif' },
  mono: { label: '等宽', value: 'var(--lb-mono)' },
}

export const editorWidths = {
  theme: { label: '跟随主题', value: '' },
  narrow: { label: '窄', value: '680px' },
  standard: { label: '标准', value: '860px' },
  wide: { label: '宽', value: '1080px' },
  full: { label: '全宽', value: '100%' },
}

export interface EditorTypography {
  family: keyof typeof editorFonts
  size: number | null
  lineHeight: number | null
  width: keyof typeof editorWidths
}

function clamp(value: unknown, min: number, max: number, scale: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return Math.min(max, Math.max(min, Math.round(value * scale) / scale))
}

export function normalizeTypography(input?: Partial<EditorTypography> | null): EditorTypography {
  const { family, size, lineHeight, width } = input ?? {}
  return {
    family: typeof family === 'string' && Object.keys(editorFonts).includes(family) ? family : 'theme',
    size: clamp(size, 14, 22, 1),
    lineHeight: clamp(lineHeight, 1.4, 2.2, 20),
    width: typeof width === 'string' && Object.keys(editorWidths).includes(width) ? width : 'theme',
  }
}

// Omit unset overrides so each theme and source mode retain their native defaults.
export function typographyVariables(settings: EditorTypography) {
  const { family, size, lineHeight, width } = normalizeTypography(settings)
  const vars: Record<string, string> = {}
  if (family !== 'theme') vars['--lb-editor-font'] = editorFonts[family].value
  if (size !== null) vars['--lb-editor-size'] = size + 'px'
  if (lineHeight !== null) vars['--lb-editor-line-height'] = String(lineHeight)
  if (width !== 'theme') vars['--lb-editor-width'] = editorWidths[width].value
  return vars
}
