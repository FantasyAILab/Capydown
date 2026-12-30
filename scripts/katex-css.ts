import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

// Standalone exports have no app asset directory. Embed only WOFF2, which
// Chromium supports, and drop the redundant WOFF and TrueType fallbacks.
const cssPath = createRequire(import.meta.url).resolve('katex/dist/katex.min.css')
const css = readFileSync(cssPath, 'utf8').replace(/src:url\((fonts\/[^)]+\.woff2)\)[^}]+/g, (_, file) => {
  const data = readFileSync(join(dirname(cssPath), file)).toString('base64')
  return `src:url(data:font/woff2;base64,${data}) format("woff2")`
})

export const katexDefine = { __KATEX_EXPORT_CSS__: JSON.stringify(css) }
