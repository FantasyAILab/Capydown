import frontMatter from 'front-matter'
import { parseFrontMatter } from '../../../shared/front-matter'
import { extractOutline } from './markdown-utils'

export interface PublishFields { title: string, author: string, tags: string, summary: string }
const key = 'lb-publish-fields'
const fields = ['title', 'author', 'tags', 'summary'] as const

function saved(storage: Storage): [string, Partial<PublishFields>][] {
  try {
    const data = JSON.parse(storage.getItem(key) || '[]')
    return data.filter((row: unknown) => Array.isArray(row) && typeof row[0] === 'string' && row[1] && typeof row[1] === 'object')
  }
  catch { return [] }
}

export function publishFields(source: string, path: string, storage: Storage) {
  const { yaml } = parseFrontMatter(source)
  let meta: Record<string, unknown> = {}
  if (yaml) {
    try { meta = frontMatter<Record<string, unknown>>(`---\n${yaml}---`).attributes || {} }
    catch { /* Malformed metadata doesn't prevent editing publication fields. */ }
  }
  const string = (value: unknown) => typeof value === 'string' ? value : ''
  const defaults: PublishFields = {
    title: string(meta.title) || extractOutline(source).find(h => h.level === 1)?.text || '',
    author: string(meta.author),
    tags: Array.isArray(meta.tags) ? meta.tags.map(string).filter(Boolean).join(', ') : string(meta.tags),
    summary: string(meta.description) || string(meta.summary),
  }
  const overrides = saved(storage).find(([file]) => file === path)?.[1]
  const values = { ...defaults }
  for (const field of fields) {
    const value = overrides?.[field]
    if (typeof value === 'string') values[field] = value
  }
  return { defaults, values }
}

// Store only explicit overrides, so a changed H1 or YAML title still takes effect.
export function rememberFields(storage: Storage, path: string, defaults: PublishFields, values: PublishFields) {
  if (!path) return
  const overrides: Partial<PublishFields> = {}
  for (const field of fields)
    if (values[field] !== defaults[field]) overrides[field] = values[field]
  const rows = saved(storage).filter(([file]) => file !== path)
  if (Object.keys(overrides).length) rows.unshift([path, overrides])
  storage.setItem(key, JSON.stringify(rows.slice(0, 100)))
}
