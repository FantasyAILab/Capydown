/** Keep in sync with electron-builder.yml fileAssociations. */
export const MARKDOWN_EXTENSIONS = ['md', 'markdown', 'mdown', 'mkd', 'mkdn'] as const
export type OpenFileType = 'markdown' | 'image' | 'pdf' | 'other'

export function fileExtension(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? ''
  const dot = name.lastIndexOf('.')
  return dot > 0 && name !== '..' ? name.slice(dot) : ''
}

export function fileStem(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? ''
  return name.slice(0, name.length - fileExtension(name).length)
}

export function renamedFile(original: string, input: string): string {
  return fileExtension(input) ? input : input + fileExtension(original)
}

export function isMarkdownFile(path: string): boolean {
  const ext = fileExtension(path).slice(1).toLowerCase()
  return MARKDOWN_EXTENSIONS.some(value => value === ext)
}

export const isWritableDocument = isMarkdownFile

export function stripMarkdownExtension(name: string): string {
  return isMarkdownFile(name) ? name.slice(0, name.lastIndexOf('.')) : name
}

export function fileTypeOf(path: string): OpenFileType {
  if (isMarkdownFile(path)) return 'markdown'
  const ext = fileExtension(path).slice(1).toLowerCase()
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'avif', 'webp', 'svg', 'ico'].includes(ext)) return 'image'
  return ext === 'pdf' ? 'pdf' : 'other'
}

export function isSameOrDescendant(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}/`) || path.startsWith(`${root}\\`)
}
