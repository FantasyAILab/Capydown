import { createHash } from 'node:crypto'
import * as fs from 'node:fs/promises'
import { join } from 'node:path'
import type { DocumentSnapshot, RecoveryDraft, RecoveryEntry } from '../shared/document-version'
import { atomicWrite } from './atomic-write'

const key = (file: string) => createHash('sha256').update(file).digest('hex')
const pattern = /^([a-f0-9]{64})-(\d+)-(draft|saved)\.json$/

export function createRecoveryStore(dir: string, perFile = 10, total = 100, maxBytes = 64 * 1024 * 1024) {
  let last = 0
  let pending = Promise.resolve()
  function enqueue<T>(task: () => Promise<T>) {
    const result = pending.then(task)
    pending = result.then(() => {}, () => {})
    return result
  }

  async function entries() {
    await fs.mkdir(dir, { recursive: true, mode: 0o700 })
    return (await fs.readdir(dir)).flatMap((id) => {
      const match = pattern.exec(id)
      return match ? [{ id, createdAt: Number(match[2]), kind: match[3] as RecoveryEntry['kind'] }] : []
    }).sort((a, b) => b.createdAt - a.createdAt)
  }

  function location(file: string, id: string) {
    if (pattern.exec(id)?.[1] !== key(file)) throw new Error('Invalid recovery entry')
    return join(dir, id)
  }

  function record(file: string, content: string, baseline: string, kind: RecoveryEntry['kind']) {
    return enqueue(async () => {
      const previous = await entries()
      last = Math.max(Date.now(), last + 1, (previous[0]?.createdAt ?? 0) + 1)
      const hash = key(file)
      const id = `${hash}-${last}-${kind}.json`
      const body = JSON.stringify({ id, createdAt: last, kind, content, baseline })
      let bytes = Buffer.byteLength(body)
      if (bytes > maxBytes) throw new Error('Recovery snapshot too large')
      await atomicWrite(join(dir, id), body, true)
      let count = 1
      let local = 1
      for (const entry of previous) {
        const same = entry.id.startsWith(hash)
        // A save supersedes its checkpoint. Only the newest unsaved draft is actionable.
        const path = join(dir, entry.id)
        if (count >= total || (same && (entry.kind === 'draft' || local >= perFile))) {
          await fs.unlink(path)
          continue
        }
        const size = (await fs.stat(path)).size
        if (bytes + size > maxBytes) {
          await fs.unlink(path)
          continue
        }
        bytes += size
        count++
        if (same) local++
      }
    })
  }

  // The first edit of an existing file must also leave its pre-edit version recoverable.
  async function rememberPrevious(file: string, disk: DocumentSnapshot) {
    const known = await enqueue(async () => {
      const hash = key(file)
      const latest = (await entries()).find(entry => entry.kind === 'saved' && entry.id.startsWith(hash))
      if (!latest) return false
      const saved = JSON.parse(await fs.readFile(location(file, latest.id), 'utf8'))
      return saved.baseline === disk.fingerprint
    })
    if (!known) await record(file, disk.content, disk.fingerprint, 'saved')
  }

  return {
    record,
    rememberPrevious,
    list: (file: string) => enqueue(async () => (await entries()).filter(e => e.id.startsWith(key(file)))),
    read: (file: string, id: string): Promise<RecoveryDraft> => enqueue(async () =>
      JSON.parse(await fs.readFile(location(file, id), 'utf8'))),
    discard: (file: string, id: string) => enqueue(() => fs.rm(location(file, id), { force: true })),
  }
}
