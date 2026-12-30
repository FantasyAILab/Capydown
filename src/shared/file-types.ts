/** Keep in sync with electron-builder.yml fileAssociations. */
export const MARKDOWN_EXTENSIONS = ['md', 'markdown', 'mdown', 'mkd', 'mkdn'] as const
export type OpenFileType = 'markdown' | 'image' | 'pdf' | 'other'

function extension(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? ''
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
}

export function isMarkdownFile(path: string): boolean {
  const ext = extension(path)
  return MARKDOWN_EXTENSIONS.some(value => value === ext)
}

export const isWritableDocument = isMarkdownFile

export function stripMarkdownExtension(name: string): string {
  return isMarkdownFile(name) ? name.slice(0, name.lastIndexOf('.')) : name
}

export function fileTypeOf(path: string): OpenFileType {
  if (isMarkdownFile(path)) return 'markdown'
  const ext = extension(path)
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'].includes(ext)) return 'image'
  return ext === 'pdf' ? 'pdf' : 'other'
}

export function isSameOrDescendant(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}/`) || path.startsWith(`${root}\\`)
}
