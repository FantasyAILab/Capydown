import type { EditorState, TransactionSpec } from '@codemirror/state'
import { fileTypeOf, isMarkdownFile } from '../../../shared/file-types'

function absolute(path: string) {
  return /^(?:\/|[a-z]:[\\/]|\\\\)/i.test(path) && !path.includes('\0')
}

/** Native paths are absolute. Compare complete components, including drive/UNC roots. */
export function droppedLink(path: string, document: string, workspace: string) {
  const windows = /^(?:[a-z]:[\\/]|[\\/]{2})/i.test(path)
  const parts = (value: string) => value.replace(/\\/g, '/').split('/').filter(Boolean)
  const same = (a: string, b: string) => windows ? a.toLowerCase() === b?.toLowerCase() : a === b
  const file = parts(path)
  const dir = parts(document).slice(0, -1)
  const root = parts(workspace)
  const inside = (base: string[], target: string[]) => base.every((part, i) => same(part, target[i]))
  const relative = absolute(document) && (inside(dir, file)
    || (absolute(workspace) && inside(root, dir) && inside(root, file)))
  const encoded = file.map(part => encodeURIComponent(part).replace(/\(/g, '%28').replace(/\)/g, '%29'))
  let href: string
  if (relative) {
    let common = 0
    while (common < dir.length && same(dir[common], file[common])) common++
    href = '../'.repeat(dir.length - common) + encoded.slice(common).join('/') || '.'
  }
  else {
    if (/^[a-z]:$/i.test(file[0])) encoded[0] = file[0]
    href = (/^[\\/]{2}/.test(path) ? 'file://' : 'file:///') + encoded.join('/')
  }
  const label = (file.at(-1) || '/').replace(/[\r\n]/g, ' ').replace(/[\\[\]`*_<>|]/g, '\\$&')
  return `[${label}](${href})`
}

interface DropContext {
  document: string
  workspace: string
  readOnly: boolean
  treeNode: (path: string) => { id: string, type: string } | null
}

interface DirectoryItem extends DataTransferItem {
  getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>
}

/** Decide synchronously, while the browser still allows reading the drag data store. */
export function planFileDrop(data: DataTransfer, ctx: DropContext) {
  const markdown: string[] = []
  const images: File[] = []
  const links: string[] = []
  const folderPaths: string[] = []
  const folders: Promise<FileSystemHandle | null>[] = []
  const items: DirectoryItem[] = Array.from(data.items).filter(item => item.kind === 'file')

  // Electron 28 exposes the absolute path on native File objects only.
  function add(file: File & { path?: string }) {
    const path = file.path
    if (path && absolute(path) && isMarkdownFile(path)) markdown.push(path)
    else if (!ctx.readOnly) {
      if (file.type.startsWith('image/') || fileTypeOf(file.name) === 'image') images.push(file)
      else if (path && absolute(path)) links.push(droppedLink(path, ctx.document, ctx.workspace))
    }
  }

  for (const [index, item] of items.entries()) {
    if (item.webkitGetAsEntry?.()?.isDirectory) {
      // Request the handle before the drop event expires. A denied request
      // must not prevent other files in the same drop from being processed.
      try {
        if (!ctx.readOnly && item.getAsFileSystemHandle) {
          folders.push(item.getAsFileSystemHandle().catch(() => null))
          const file = item.getAsFile() as (File & { path?: string }) | null
          folderPaths.push(file?.path && absolute(file.path) ? file.path : '')
        }
      }
      catch {}
      continue
    }
    const file = item.getAsFile() ?? data.files[index]
    if (file) add(file)
  }
  if (!items.length) {
    for (const file of Array.from(data.files)) add(file)
  }

  // The sidebar supplies a node identity instead of a native File. Never open
  // arbitrary paths supplied by another application's custom drag payload.
  const path = data.getData('nodePath')
  if (!items.length && !data.files.length && path && absolute(path)) {
    const node = ctx.treeNode(path)
    if (node && node.id === data.getData('nodeId') && node.type === data.getData('nodeType')) {
      if (node.type === 'file' && isMarkdownFile(path)) markdown.push(path)
      else if (!ctx.readOnly) {
        const embed = node.type === 'file' && fileTypeOf(path) === 'image'
        links.push((embed ? '!' : '') + droppedLink(path, ctx.document, ctx.workspace))
      }
    }
  }
  if (!markdown.length && !images.length && !links.length && !folders.length) return null
  return { markdown, images, links, folders, folderPaths }
}

export function dropInsertion(state: EditorState, pos: number, links: string[]): TransactionSpec {
  const insert = state.toText(links.join(state.lineBreak))
  return {
    changes: { from: pos, insert },
    selection: { anchor: pos + insert.length },
    userEvent: 'input.drop',
  }
}

export async function openDroppedMarkdown(paths: string[], flushSave: () => Promise<boolean>, open: (path: string) => Promise<void>) {
  for (const path of paths) {
    if (!await flushSave()) return
    await open(path)
  }
}
