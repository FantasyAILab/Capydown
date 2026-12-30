import { readFileSync } from 'node:fs'
import { useStorage } from '@vueuse/core'
import { createPinia } from 'pinia'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { EDITOR_THEMES, isDarkEditorTheme, useWorkbenchStore } from '../../src/renderer/src/stores/workbench'
import { APP_COMMANDS } from '../../src/shared/commands'

function tokens(file: string, selector: string) {
  const css = readFileSync(`src/renderer/src/assets/${file}.css`, 'utf8')
  const block = css.split(selector + ' {')[1].split('}')[0]
  return Object.fromEntries(Array.from(block.matchAll(/--([\w-]+):\s*([^;]+);/g), m => [m[1], m[2]]))
}

const marvel = tokens('marvel-theme', ":root[data-lb-theme='marvel']")

// Relative luminance of hex colors and the HSL channels used by shadcn.
function luminance(color: string) {
  const [h, s, l] = color.split(' ').map(parseFloat)
  const rgb = color.startsWith('#')
    ? color.slice(1).match(/../g)!.map(x => Number.parseInt(x, 16) / 255)
    : [0, 8, 4].map(n => {
        const k = (n + h / 30) % 12
        return l / 100 - s / 100 * Math.min(l / 100, 1 - l / 100) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
      })
  const [r, g, b] = rgb.map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return r * 0.2126 + g * 0.7152 + b * 0.0722
}

function check(fg: string, bg: string, minimum = 4.5) {
  const a = luminance(marvel[fg]) + 0.05
  const b = luminance(marvel[bg] ?? bg) + 0.05
  expect(Math.max(a, b) / Math.min(a, b), `${fg} on ${bg}`).toBeGreaterThanOrEqual(minimum)
}

afterEach(() => { vi.unstubAllGlobals() })

describe('editor themes', () => {
  it('registers Marvel once as a dark theme', () => {
    expect(EDITOR_THEMES.map(t => t.id)).toEqual(['github', 'newsprint', 'night', 'marvel'])
    expect(EDITOR_THEMES.map(t => isDarkEditorTheme(t.id))).toEqual([false, false, true, true])
    expect(APP_COMMANDS.filter(c => c.id === 'theme.marvel').map(c => c.label)).toEqual(['Marvel 漫威'])
  })

  it('covers the complete workbench and both dialog palettes', () => {
    const required = {
      ...tokens('workbench', ":root[data-lb-theme='github']"),
      ...tokens('index', ':root'),
      ...tokens('index', '.dark'),
    }
    expect(Object.keys(marvel)).toEqual(expect.arrayContaining(Object.keys(required)))
  })

  it('keeps prose, highlights, alerts, dialogs and controls legible', () => {
    const syntax = Object.keys(marvel).filter(k => k.startsWith('tok-'))
    for (const bg of ['bg', 'code-bg', 'selection', 'search-match', 'search-current', 'hover', 'active', 'popover-bg']) {
      for (const fg of ['lb-fg', 'lb-muted', 'lb-fg-strong', 'lb-link', 'lb-quote-fg', ...syntax])
        check(fg, 'lb-' + bg)
    }
    check('lb-faint', 'lb-hover')
    check('lb-sidebar-fg', 'lb-sidebar-bg')
    check('lb-comic-gold', 'lb-inline-code-bg')
    check('lb-comic-red', 'lb-bg', 3)
    check('lb-focus-ring', 'lb-bg', 3)
    check('lb-focus-ring', 'lb-popover-bg', 3)
    check('lb-accent-fg', 'lb-accent')
    for (const [type, bg] of Object.entries({ note: '#182336', tip: '#18242e', important: '#1d2136', warning: '#202125', caution: '#211f2d' })) {
      check('lb-alert-' + type, bg)
      check('lb-fg', bg)
    }
    check('foreground', 'background')
    for (const bg of ['primary', 'secondary', 'muted', 'accent', 'card', 'popover', 'destructive'])
      check(bg + '-foreground', bg)
  })

  it('remembers both manual choices across restarts and allows system Night again', async () => {
    const data = new Map<string, string>()
    const storage = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
      removeItem: (key: string) => data.delete(key),
    }
    const prefersDark = ref(false)
    for (const [name, fn] of Object.entries({ computed, ref, shallowRef, watch, usePreferredDark: () => prefersDark }))
      vi.stubGlobal(name, fn)
    vi.stubGlobal('useStorage', (key: string, initial: string) => useStorage(key, initial, storage))
    const wb = useWorkbenchStore(createPinia())
    expect(wb.effectiveTheme).toBe('github')
    wb.setTheme('newsprint')
    wb.setTheme('marvel')
    expect(wb.followSystem).toBe(false)
    wb.toggleDark()
    expect(wb.effectiveTheme).toBe('newsprint')
    await nextTick()
    const restored = useWorkbenchStore(createPinia())
    restored.toggleDark()
    expect(restored.effectiveTheme).toBe('marvel')
    prefersDark.value = true
    restored.followSystem = true
    expect(restored.effectiveTheme).toBe('night')
    restored.setTheme('marvel')
    expect(restored.menuState.theme).toBe('marvel')
  })
})
