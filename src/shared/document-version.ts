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

export interface RecoveryEntry {
  id: string
  createdAt: number
  kind: 'draft' | 'saved'
}

export interface RecoveryDraft extends RecoveryEntry {
  content: string
  baseline: string
}
