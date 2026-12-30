import { htmlTableCells } from './html-paste'

/** Quoted separators and line breaks belong to the field, including in spreadsheet TSV. */
function delimitedRows(text: string, delimiter: string): string[][] | null {
  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let quoted = false
  let closed = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char !== '"') value += char
      else if (text[i + 1] === '"') {
        value += '"'
        i++
      }
      else {
        quoted = false
        closed = true
      }
    }
    else if (char === delimiter || char === '\n') {
      row.push(value)
      value = ''
      closed = false
      if (char === '\n') {
        rows.push(row)
        row = []
      }
    }
    else if (closed) return null
    else if (char === '"' && !value) quoted = true
    else value += char
  }
  if (quoted) return null
  if (!text.endsWith('\n') || !rows.length) rows.push([...row, value])
  return rows
}

export function clipboardTable(data: Pick<DataTransfer, 'getData' | 'types'>, selected: boolean): string[][] | null {
  const html = htmlTableCells(data.getData('text/html'))
  if (html) return html
  const tsv = data.getData('text/tab-separated-values')
  const csv = data.getData('text/csv')
  const text = (tsv || csv || data.getData('text/plain')).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  // Internal selections contain literal Markdown quotes, not CSV quoting.
  const internal = data.types.includes('application/x-capydown-cells')
  if (!internal) {
    if (tsv || csv) return delimitedRows(text, tsv ? '\t' : ',')
    if (text.includes('\t')) {
      const rows = delimitedRows(text, '\t')
      if (rows?.some(row => row.length > 1)) return rows
    }
    if (text.includes(',') || text.startsWith('"')) {
      const rows = delimitedRows(text, ',')
      // Keep prose and inconsistent comma counts on the ordinary paste path.
      if (rows?.length && rows.every(row => row.length === rows[0].length)) {
        const grid = rows[0].length > 1 && (rows.length > 1 || /,(?:\S|$)/.test(text) || text.startsWith('"'))
        const quotedField = text.startsWith('"') && /[,\t\n]/.test(text)
        if (grid || quotedField) return rows
      }
    }
  }
  if (!internal && (!selected || !data.types.includes('text/plain'))) return null
  return text.replace(/\n$/, '').split('\n').map(line => line.split('\t'))
}
