export type MarkdownImportResult =
  | { canceled: true }
  | { canceled: false, error: string }
  | { canceled: false, filePath: string }
