import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { shell } from 'electron'
import { removeFile, removeFolder } from '../../src/main/local'

vi.mock('../../resources/markdown.md?asset', () => ({ default: 'sample.md' }))
vi.mock('electron', () => ({ app: { getPath: () => '/docs' }, shell: { trashItem: vi.fn() } }))
vi.mock('../../src/main/store', () => ({}))

it('moves files and whole folders through the system Trash API', async () => {
  expect(await removeFile('/docs', 'a.md')).toBe(join('/docs', 'a.md'))
  expect(await removeFolder('/docs/sub')).toBe('/docs/sub')
  expect(vi.mocked(shell.trashItem).mock.calls).toEqual([[join('/docs', 'a.md')], ['/docs/sub']])
})

it('reports failure without attempting permanent deletion', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    vi.mocked(shell.trashItem).mockRejectedValue(new Error('No Trash'))
    expect(await removeFile('/docs', 'b.md')).toBe('')
    expect(await removeFolder('/docs/sub')).toBe('')
  }
  finally {
    log.mockRestore()
  }
})
