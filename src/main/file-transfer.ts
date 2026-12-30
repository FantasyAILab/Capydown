import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import type { ConflictStrategy, TransferResult } from '../shared/file-transfer'

async function inspect(file: string) {
  try {
    return await fs.lstat(file)
  }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

function contains(parent: string, child: string): boolean {
  const rel = path.relative(parent, child)
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel)
}

// Claim the destination exclusively even if another process wins the race after lstat.
async function transferExclusive(source: string, target: string, folder: boolean, move: boolean) {
  if (!folder) {
    if (!move) {
      await fs.copyFile(source, target, fs.constants.COPYFILE_EXCL)
      return
    }
    // Reserve the name before rename, including on volumes without hard links.
    await fs.writeFile(target, '', { flag: 'wx' })
    try {
      await fs.rename(source, target)
    }
    catch (error) {
      await fs.unlink(target)
      throw error
    }
    return
  }

  // Windows rename already refuses an existing directory. POSIX rename can
  // replace an empty directory, so reserve it with a non-recursive mkdir.
  if (move && process.platform === 'win32') {
    await fs.rename(source, target)
    return
  }
  await fs.mkdir(target)
  try {
    if (move) await fs.rename(source, target)
    else await fs.cp(source, target, { recursive: true, force: false, errorOnExist: true, verbatimSymlinks: true })
  }
  catch (error) {
    // Only remove an empty reservation, never a concurrently populated folder.
    await fs.rmdir(target).catch(() => {})
    throw error
  }
}

async function replace(source: string, target: string, folder: boolean, move: boolean) {
  const temp = await fs.mkdtemp(path.join(path.dirname(target), '.capydown-'))
  const backup = path.join(temp, 'original')
  await fs.rename(target, backup)
  try {
    await transferExclusive(source, target, folder, move)
  }
  catch (error) {
    if (await inspect(target))
      throw new Error(`操作失败，原文件已保留在 ${backup}`)
    await transferExclusive(backup, target, folder, true)
    await fs.rmdir(temp)
    throw error
  }
  await fs.rm(temp, { recursive: true })
}

export async function transferNode(
  operation: 'move' | 'copy', source: string, target: string, strategy: ConflictStrategy = 'abort',
): Promise<TransferResult> {
  try {
    const stat = await fs.lstat(source)
    const folder = stat.isDirectory()
    const move = operation === 'move'
    const realSource = stat.isSymbolicLink() ? path.resolve(source) : await fs.realpath(source)
    const parent = await fs.realpath(path.dirname(target))
    const destination = path.join(parent, path.basename(target))
    if (folder && (contains(realSource, parent) || contains(destination, realSource)))
      throw new Error('不能将文件夹移动或复制到自身、子目录或覆盖其上级目录')

    const ext = folder ? '' : path.extname(target)
    const stem = target.slice(0, target.length - ext.length)
    for (let i = 0; ; i++) {
      const candidate = i === 0 ? target : `${stem} (${i})${ext}`
      const existing = await inspect(candidate)
      if (existing) {
        if (strategy === 'keep-both') continue
        if (folder && existing.isDirectory() && contains(await fs.realpath(candidate), realSource))
          throw new Error('不能覆盖源文件夹或其上级目录')
        const same = existing.dev === stat.dev && existing.ino === stat.ino
        const canReplace = !same && existing.isDirectory() === folder
        if (strategy !== 'replace' || !canReplace)
          return { ok: false, conflict: true, canReplace }
        await replace(source, candidate, folder, move)
      }
      else {
        try {
          await transferExclusive(source, candidate, folder, move)
        }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
          if (strategy === 'keep-both') continue
          return { ok: false, conflict: true, canReplace: false }
        }
      }
      return { ok: true, path: candidate }
    }
  }
  catch (error) {
    return { ok: false, conflict: false, error: String(error) }
  }
}
