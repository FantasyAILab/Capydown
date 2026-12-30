import { randomUUID } from 'node:crypto'
import * as fs from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

async function replace(temp: string, target: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(temp, target)
      return
    }
    catch (error) {
      // Windows can briefly lock a file during indexing. Never unlink the original.
      const code = (error as NodeJS.ErrnoException).code
      if (process.platform !== 'win32' || attempt >= 4 || !['EPERM', 'EACCES', 'EBUSY'].includes(code ?? ''))
        throw error
      await delay(25 * (attempt + 1))
    }
  }
}

export async function atomicWrite(file: string, content: string, exclusive = false) {
  let target = file
  let mode: number | undefined
  if (!exclusive) {
    try {
      target = await fs.realpath(file)
      mode = (await fs.stat(target)).mode & 0o777
      await fs.access(target, fs.constants.W_OK)
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      exclusive = true
    }
  }

  const temp = join(dirname(target), `.capydown-tmp-${process.pid}-${randomUUID()}`)
  const handle = await fs.open(temp, 'wx', mode === undefined ? 0o666 : 0o600)
  try {
    try {
      await handle.writeFile(content, 'utf8')
      if (mode !== undefined) await handle.chmod(mode)
      await handle.sync()
    }
    finally {
      await handle.close()
    }
    // link publishes a complete new file without clobbering a concurrent creator.
    if (exclusive) await fs.link(temp, target)
    else await replace(temp, target)
  }
  finally {
    await fs.rm(temp, { force: true })
  }
}
