import { parseHTML } from 'linkedom'
import { afterEach, expect, it, vi } from 'vitest'
import { pngSlices } from '../../src/main/export/png'
import { normalizePngOptions, type PngOptions } from '../../src/shared/png-options'
import { buildPngHtml } from '../../src/renderer/src/utils/export-document'

vi.mock('electron', () => ({}))
vi.mock('mermaid', () => ({ default: {} }))
vi.mock('dompurify', () => ({ default: { sanitize: (html: string) => html } }))
vi.mock('../../src/renderer/src/utils/index', () => ({ getStyleString: () => '' }))
afterEach(() => { vi.unstubAllGlobals() })

it('normalizes unknown PNG presets and unsupported output scales', () => {
  const invalid = { layout: 'wide', scale: 10, sliceHeight: -1 } as unknown as PngOptions
  expect(normalizePngOptions(invalid)).toEqual({ layout: 'standard', scale: 2, sliceHeight: 0 })
  expect(normalizePngOptions(null)).toEqual(normalizePngOptions())
})

it('uses the selected filename for unsliced or exact-fit articles', () => {
  expect(pngSlices('a.png', 9100, normalizePngOptions())).toEqual([
    { path: 'a.png', clip: { x: 0, y: 0, width: 832, height: 9100, scale: 1 } },
  ])
  const settings = normalizePngOptions({ layout: 'wechat', scale: 1, sliceHeight: 6000 })
  expect(pngSlices('a.PNG', 6000, settings).map(s => s.path)).toEqual(['a.PNG'])
  expect(pngSlices('a.PNG', 12000, settings).map(s => s.path)).toEqual(['a-1.png', 'a-2.png'])
})

it('covers every row exactly once at 3x without exceeding the output pixel limit', () => {
  const settings = normalizePngOptions({ layout: 'wechat', scale: 3, sliceHeight: 4000 })
  const slices = pngSlices('/dir.png/a.b.png', 4000, settings)
  expect(slices.map(s => s.clip.y)).toEqual([0, 1333, 2666, 3999])
  expect(slices.map(s => s.clip.height * 3)).toEqual([3999, 3999, 3999, 3])
  expect(slices[3].path).toBe('/dir.png/a.b-4.png')
})

it('rejects empty, invalid or excessively large output before capturing', () => {
  for (const height of [0, NaN, Infinity, 1e9])
    expect(() => pngSlices('a.png', height, normalizePngOptions())).toThrow()
})

it('selects the standalone or WeChat content and loads lazy local images before capture', async () => {
  vi.stubGlobal('DOMParser', class {
    parseFromString(body: string) { return parseHTML(`<html>${body}</html>`).document }
  })
  const readImageAsBase64 = vi.fn(async () => 'data:image/png;base64,abc')
  vi.stubGlobal('window', { $api: { readImageAsBase64 } })
  const opts = { markdown: '# Standalone', title: '', theme: 'github', baseDir: '/docs' } as const
  expect(await buildPngHtml(opts)).toContain('<h1 id="standalone">Standalone</h1>')
  const mobile = await buildPngHtml(opts, '<section>WeChat<img loading="lazy" src="a.png"></section>')
  expect(mobile).toContain('WeChat')
  expect(mobile).not.toContain('Standalone')
  expect(mobile).not.toContain('loading="lazy"')
  expect(mobile).toContain('data:image/png;base64,abc')
  expect(readImageAsBase64).toHaveBeenCalledWith('/docs/a.png')
})
