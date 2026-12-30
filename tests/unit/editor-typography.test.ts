import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { normalizeTypography, typographyVariables } from '../../src/renderer/src/editor/typography'
import { workbenchSettings } from './workbench-settings'

afterEach(() => { vi.unstubAllGlobals() })

describe('editor canvas typography', () => {
  it('leaves theme defaults intact and ignores corrupt or unknown presets', () => {
    const defaults = { family: 'theme', width: 'theme', size: null, lineHeight: null }
    expect(normalizeTypography()).toEqual(defaults)
    expect(typographyVariables(normalizeTypography())).toEqual({})
    expect(normalizeTypography({ size: NaN, lineHeight: Infinity })).toEqual(defaults)
    const data = new Map([['lb-editor-typography', '{"family":"constructor","width":"123px","size":"14px"}']])
    expect(workbenchSettings(data).wb.typography).toEqual(defaults)
  })

  it('clamps numeric values and emits only editor variables', () => {
    expect(normalizeTypography({ size: 4, lineHeight: 3 })).toMatchObject({ size: 14, lineHeight: 2.2 })
    expect(normalizeTypography({ size: 99, lineHeight: -1 })).toMatchObject({ size: 22, lineHeight: 1.4 })
    expect(typographyVariables({ family: 'mono', size: 17.9, lineHeight: 1.74, width: 'full' })).toEqual({
      '--lb-editor-font': 'var(--lb-mono)',
      '--lb-editor-size': '18px',
      '--lb-editor-line-height': '1.75',
      '--lb-editor-width': '100%',
    })
  })

  it('persists canvas overrides across theme switches and restarts independently of WeChat formatting', async () => {
    const wechat = { fonts: 'Georgia', size: '15px', color: '#447788', codeBlockTheme: 'github' }
    const data = new Map(Object.entries(wechat))
    const { wb, restart } = workbenchSettings(data)
    expect(wb.editorStyle).toEqual({})
    wb.setTypography({ family: 'serif', size: 18 })
    wb.setTypography({ lineHeight: 2, width: 'wide' })
    wb.setTheme('marvel')
    expect(wb.editorStyle['--lb-editor-size']).toBe('18px')
    expect(wb.editorStyle['--lb-editor-width']).toBe('1080px')
    expect(wb.editorStyle['--lb-editor-font']).toContain('Georgia')
    await nextTick()
    const restored = restart()
    expect(restored.typography).toEqual({ family: 'serif', size: 18, lineHeight: 2, width: 'wide' })
    expect(Object.fromEntries(data)).toMatchObject(wechat)
    restored.setTypography({ size: null })
    expect(restored.editorStyle).not.toHaveProperty('--lb-editor-size')
    restored.resetTypography()
    await nextTick()
    expect(restart().editorStyle).toEqual({})
    expect(Object.fromEntries(data)).toMatchObject(wechat)
  })
})
