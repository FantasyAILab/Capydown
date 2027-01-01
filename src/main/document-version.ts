import { atomicWrite } from './atomic-write'
import { createHash } from 'node:crypto'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import type { DocumentSnapshot, SavedDocument, SaveResult } from '../shared/document-version'

export function fingerprint(data: Buffer | string) {
  return createHash('sha256').update(data).digest('hex')
}

export async function readDocument(file: string): Promise<DocumentSnapshot> {
  const data = await fs.readFile(file)
  return { content: data.toString('utf8'), fingerprint: fingerprint(data) }
}

// null means the user confirmed re-creating a deleted document. Never truncate
// a file that has reappeared in the meantime.
export async function saveDocument(file: string, content: string, expected: string | null, replaced?: (disk: DocumentSnapshot) => void): Promise<SaveResult> {
  let disk: DocumentSnapshot | null
  try {
    disk = await readDocument(file)
  }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    disk = null
  }
  const diskFingerprint = disk?.fingerprint ?? null
  if (diskFingerprint !== expected)
    return { ok: false, conflict: true, diskContent: disk?.content ?? null, diskFingerprint }

  await atomicWrite(file, content, !disk)
  if (disk && disk.content !== content) replaced?.(disk)
  return { ok: true, path: file, fingerprint: fingerprint(content) }
}

export async function saveConflictCopy(file: string, content: string): Promise<SavedDocument> {
  const { dir, name, ext } = path.parse(file)
  for (let i = 1; ; i++) {
    const copy = path.join(dir, `${name} (冲突副本 ${i})${ext}`)
    try {
      await atomicWrite(copy, content, true)
      return { ok: true, path: copy, fingerprint: fingerprint(content) }
    }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    }
  }
}
