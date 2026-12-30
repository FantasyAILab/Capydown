declare const __KATEX_EXPORT_CSS__: string

export function mathStyles(html: string): string {
  return html.includes('class="katex"') ? `<style>${__KATEX_EXPORT_CSS__}</style>` : ''
}

export function standaloneHtml(htmlStr: string): string {
  return `<html><head><meta charset="utf-8" />${mathStyles(htmlStr)}</head><body><div style="width: 750px; margin: auto;">${htmlStr}</div></body></html>`
}
