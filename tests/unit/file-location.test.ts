import { expect, it } from 'vitest'
import { tabLabels, workspaceRelativePath } from '../../src/shared/file-location'

it.each([
  ['/Desktop/vibecoding/hepha-skill/README.zh-CN.md', '/Desktop/vibecoding', 'hepha-skill/README.zh-CN.md'],
  ['/项目/含 空格/文稿 #1.md', '/项目/', '含 空格/文稿 #1.md'],
  ['/abc/文稿.md', '/', 'abc/文稿.md'],
  ['C:\\Work\\项目\\README.md', 'c:\\work\\', '项目/README.md'],
  ['\\\\server\\share\\Folder\\File.md', '\\\\server\\share', 'Folder/File.md'],
  ['/Desktop/vibecoding2/demo.md', '/Desktop/vibecoding', null],
  ['/Desktop/outside.md', '/other', null],
  ['/doc/../other.md', '/doc', null],
  ['/doc', '/doc', null],
  ['', '/doc', null],
  ['/a/file.md', '', null],
])('copies only workspace-relative paths for %s under %s', (file, root, expected) => {
  expect(workspaceRelativePath(file, root)).toBe(expected)
})

it('shows the shortest distinguishing folders on tabs with the same name', () => {
  const paths = ['/work/a/docs/README.md', '/work/b/docs/README.md', '/work/README.md', '/work/README.zh-CN.md']
  const labels = tabLabels(paths)
  expect(paths.map(path => labels.get(path))).toEqual(['README · a/docs', 'README · b/docs', 'README · work', 'README.zh-CN'])
  expect([...tabLabels(['C:\\work\\note.md', 'C:\\work\\note.mkd']).values()]).toEqual(['note.md · work', 'note.mkd · work'])
})
