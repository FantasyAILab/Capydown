import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseHTML } from 'linkedom'
import { expect, it } from 'vitest'
import { APP_SLOGAN } from '../../src/shared/brand'

// These surfaces render before the app runs or without a JS bundle.
it.each([
  ['src/renderer/index.html', '.lb-splash-tag'],
  ['website/index.html', '.hero h1'],
  ['website/zh/index.html', '.hero h1'],
  ['docs/assets/brand/src/posters/index.html', '#river p'],
  ...['banner', 'share-card', 'social-preview', 'poster-xhs'].map(name => [`docs/assets/brand/src/${name}.html`, '.slogan']),
])('keeps the static tagline in %s in sync with the app', (file, selector) => {
  const { document } = parseHTML(readFileSync(resolve(__dirname, '../..', file), 'utf8'))
  expect(document.querySelector(selector)?.textContent?.trim()).toBe(APP_SLOGAN)
})

it('uses the welcome page logo in the inline splash', () => {
  const renderer = resolve(__dirname, '../../src/renderer')
  const logo = readFileSync(resolve(renderer, 'src/assets/images/logo-lockup.svg'), 'utf8').trim()
  const html = readFileSync(resolve(renderer, 'index.html'), 'utf8')
  expect(html).toContain(`<div class="lb-splash-lockup">${logo}</div>`)
})

it.each([
  ['docs/assets/brand/logo-mark.svg', 'website/assets/capybara.svg'],
  ['docs/assets/brand/social-preview.png', 'website/assets/social-preview.png'],
  ['build/icons/32x32.png', 'website/assets/favicon-32.png'],
  ['build/icons/512x512.png', 'website/assets/icon-512.png'],
  ['build/icon.png', 'resources/icon.png'],
])('keeps %s and %s in sync', (master, copy) => {
  const root = resolve(__dirname, '../..')
  expect(readFileSync(resolve(root, master)).equals(readFileSync(resolve(root, copy)))).toBe(true)
})
