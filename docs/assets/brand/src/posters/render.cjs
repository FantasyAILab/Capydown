// Run from the repository root with Chrome and playwright-core available.
const { chromium } = require('playwright-core')
const { join } = require('node:path')
const { pathToFileURL } = require('node:url')
const { mkdirSync } = require('node:fs')

async function render() {
  const out = join(__dirname, '../../posters')
  mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    page.on('pageerror', error => { throw error })
    for (const design of ['river', 'paper', 'press']) {
      for (const size of ['zh', 'en', 'portrait', 'portrait-en']) {
        const portrait = size.startsWith('portrait')
        const url = pathToFileURL(join(__dirname, 'index.html'))
        url.searchParams.set('design', design)
        url.searchParams.set('lang', size.endsWith('en') ? 'en' : 'zh')
        await page.setViewportSize(portrait ? { width: 1080, height: 1440 } : { width: 1600, height: 900 })
        await page.goto(url.href)
        await page.evaluate(async () => {
          await document.fonts.ready
          await Promise.all([...document.images].map(img => img.decode()))
        })
        const name = design + '-' + size + '.png'
        await page.screenshot({ path: join(out, name) })
        console.log(name)
      }
    }
    await page.setViewportSize({ width: 1512, height: 676 })
    await page.setContent(`
      <style>body{margin:0;background:#efefed;padding:18px;display:flex;gap:18px}img{width:480px;height:640px}</style>
      <img src="../../posters/river-portrait.png">
      <img src="../../posters/paper-portrait.png">
      <img src="../../posters/press-portrait.png">
    `)
    await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())))
    await page.screenshot({ path: join(out, 'overview.png') })
  }
  finally { await browser.close() }
}

render().catch(error => { console.error(error); process.exitCode = 1 })
