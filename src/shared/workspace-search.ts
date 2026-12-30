export interface WorkspaceQuery {
  text: string
  caseSensitive?: boolean
  wholeWord?: boolean
  regex?: boolean
}

/** One-based line and UTF-16 column. The snippet may omit either end of a long line. */
export interface WorkspaceMatch {
  line: number
  column: number
  length: number
  before: string
  hit: string
  after: string
}

export interface WorkspaceResults {
  files: { path: string, relativePath: string, matches: WorkspaceMatch[] }[]
  truncated: boolean
  skipped: number
}
