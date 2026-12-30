export interface DocumentSnapshot {
  content: string
  fingerprint: string
}

export type SavedDocument = { ok: true, path: string, fingerprint: string }
export type SaveResult = SavedDocument | {
  ok: false
  conflict: true
  diskContent: string | null
  diskFingerprint: string | null
}

export type SaveConflictChoice = 'reload' | 'overwrite' | 'copy' | 'cancel'
