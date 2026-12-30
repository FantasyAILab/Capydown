export type ConflictStrategy = 'abort' | 'replace' | 'keep-both'
export type TransferResult =
  | { ok: true, path: string }
  | { ok: false, conflict: true, canReplace: boolean }
  | { ok: false, conflict: false, error: string }
