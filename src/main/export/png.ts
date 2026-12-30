import { open, unlink, writeFile } from 'fs/promises'
import { articleWidths, normalizePngOptions, type PngOptions } from '../../shared/png-options'
import { readImageInfo } from './image-size'
import { withExportWindow } from './window'

export function pngSlices(target: string, height: number, options: PngOptions) {
  const total = Math.ceil(height)
  if (!Number.isSafeInteger(total) || total <= 0)
    throw new Error('无法测量文章高度')
  // Clip coordinates are CSS pixels. Round down to keep every seam on an
  // integral device-pixel boundary, including 4000 px at 3x.
  const step = options.sliceHeight ? Math.floor(options.sliceHeight / options.scale) : total
  const count = Math.ceil(total / step)
  const width = articleWidths[options.layout]
  if (count > 1000 || width * Math.min(step, total) * options.scale ** 2 > 100_000_000)
    throw new Error('图片过大，请降低倍率或启用分段导出')
  return Array.from({ length: count }, (_, i) => ({
    path: count === 1 ? target : target.replace(/\.png$/i, `-${i + 1}.png`),
    clip: { x: 0, y: i * step, width, height: Math.min(step, total - i * step), scale: 1 },
  }))
}

const ready = `(async () => {
  await Promise.all(Array.from(document.images, image => image.decode().catch(() => {})))
  await document.fonts.ready
  return document.documentElement.scrollHeight
})()`

/** Capture the full page without resizing the OS window or scrolling between slices. */
export function exportPng(html: string, target: string, input?: Partial<PngOptions>): Promise<string[]> {
  const options = normalizePngOptions(input)
  return withExportWindow(html, async (contents) => {
    const client = contents.debugger
    client.attach()
    const saved: string[] = []
    try {
      await client.sendCommand('Emulation.setDeviceMetricsOverride', {
        width: articleWidths[options.layout], height: 1, deviceScaleFactor: options.scale, mobile: false,
      })
      await client.sendCommand('Emulation.setScrollbarsHidden', { hidden: true })
      const { result } = await client.sendCommand('Runtime.evaluate', {
        expression: ready, awaitPromise: true, returnByValue: true,
      })
      const slices = pngSlices(target, result.value, options)
      for (const { path, clip } of slices) {
        const { data } = await client.sendCommand('Page.captureScreenshot', {
          format: 'png', captureBeyondViewport: true, fromSurface: true, clip,
        })
        const bytes = Buffer.from(data, 'base64')
        const size = readImageInfo(bytes)
        if (size?.type !== 'png' || size.width !== clip.width * options.scale || size.height !== clip.height * options.scale)
          throw new Error('长图尺寸不完整，请降低倍率或启用分段导出')
        if (slices.length === 1) {
          await writeFile(path, bytes)
          saved.push(path)
          continue
        }
        // The save dialog only confirmed the base name, never overwrite siblings.
        const file = await open(path, 'wx')
        saved.push(path)
        try { await file.writeFile(bytes) }
        finally { await file.close() }
      }
      return saved
    }
    catch (error) {
      await Promise.all(saved.map(path => unlink(path).catch(() => {})))
      if ((error as NodeJS.ErrnoException).code === 'EEXIST')
        throw new Error('分段图片已存在，请更换文件名后重试')
      throw error
    }
    finally {
      if (client.isAttached()) client.detach()
    }
  })
}
