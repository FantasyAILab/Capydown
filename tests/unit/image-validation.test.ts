import { expect, it } from 'vitest'
import { localImageError, wechatImageError } from '../../src/shared/image-asset'

const MB = 1024 * 1024

it.each(['webp', 'svg', 'bmp', 'avif'])('accepts %s locally only', (ext) => {
  const file = { name: 'cover.' + ext, type: 'image/' + (ext === 'svg' ? 'svg+xml' : ext), size: MB }
  expect(localImageError(file)).toBeUndefined()
  expect(wechatImageError(file)).toContain('公众号')
})

it.each(['jpg', 'JPEG', 'PNG', 'gif'])('applies inclusive limits for %s', (ext) => {
  const file = { name: 'file.' + ext, size: 10 * MB }
  expect(wechatImageError(file)).toBeUndefined()
  file.size++
  expect(wechatImageError(file)).toContain('10 MB')
  expect(localImageError(file)).toBeUndefined()
  file.size = 50 * MB
  expect(localImageError(file)).toBeUndefined()
  file.size++
  expect(localImageError(file)).toContain('50 MB')
})

it('rejects unsupported and mismatched types', () => {
  expect(localImageError({ name: 'test.pdf', size: 1 })).toContain('本地')
  expect(wechatImageError({ name: 'test.png', type: 'image/webp', size: 1 })).toContain('公众号')
})
