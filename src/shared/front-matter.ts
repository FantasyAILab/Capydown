// Delimiters must occupy complete lines. Only the opening delimiter may have a BOM.
const opening = /^\uFEFF?---[ \t]*\r?\n/
const closing = /^(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/m

/** Keep original offsets and line endings, including any blank lines in the body. */
export function parseFrontMatter(source: string) {
  const start = opening.exec(source)?.[0].length
  if (start) {
    const rest = source.slice(start)
    const end = closing.exec(rest)
    if (end) {
      const length = start + end.index + end[0].length
      return { length, yaml: rest.slice(0, end.index), body: source.slice(length) }
    }
  }
  return { length: 0, yaml: '', body: source }
}

export function frontMatterLength(source: string) {
  return parseFrontMatter(source).length
}

export function stripFrontMatter(source: string) {
  return parseFrontMatter(source).body
}
