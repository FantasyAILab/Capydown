// Both parsers give ordinary inline links such as [^x](url) precedence.
export const noteReference = /^\[\^([^\s[\]]+)\](?!\()/
export const noteDefinition = /^ {0,3}\[\^([^\s[\]]+)\]:[ \t]*/
export const noteIndent = /^(?: {4}| {0,3}\t)/

export function definitionText(raw: string) {
  return raw.replace(noteDefinition, '').split('\n')
    .map((line, i) => i ? line.replace(noteIndent, '') : line).join('\n').trim()
}

export interface NumberedNote<D, R> {
  number: number
  definition: D
  references: R[]
}

/** Number only defined notes in order of first use. Duplicate definitions keep the first. */
export function numberFootnotes<D extends { label: string }, R extends { label: string }>(definitions: D[], references: R[]) {
  const byLabel = new Map<string, D>()
  for (const def of definitions) {
    const key = def.label.toLowerCase()
    if (!byLabel.has(key))
      byLabel.set(key, def)
  }
  const notes = new Map<string, NumberedNote<D, R>>()
  for (const ref of references) {
    const key = ref.label.toLowerCase()
    const definition = byLabel.get(key)
    if (!definition)
      continue
    let note = notes.get(key)
    if (!note) {
      note = { number: notes.size + 1, definition, references: [] }
      notes.set(key, note)
    }
    note.references.push(ref)
  }
  return [...notes.values()]
}
