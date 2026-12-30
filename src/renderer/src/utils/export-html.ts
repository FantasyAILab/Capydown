declare const __KATEX_EXPORT_CSS__: string

export function mathStyles(html: string): string {
  return html.includes('class="katex"') ? `<style>${__KATEX_EXPORT_CSS__}</style>` : ''
}

export const screenCss = `
:root { color-scheme: light; }
body { max-width: 52rem; margin: 0 auto; padding: 1.5rem clamp(1rem, 5vw, 3rem) 4rem; font-size: 1rem; overflow-wrap: anywhere; }
a { color: #0969da; text-decoration-color: currentColor; }
pre { white-space: pre; word-break: normal; font-size: .875rem; }
pre, .katex-display, table { overflow-x: auto; }
table { display: block; }
th, td { overflow-wrap: normal; }
.markdown-alert { padding-block: .1em; color: inherit; }
.markdown-alert-title svg { vertical-align: middle; }
`
