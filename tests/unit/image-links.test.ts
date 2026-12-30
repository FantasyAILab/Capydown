import { expect, it } from 'vitest'
import { movedImageChanges } from '../../src/renderer/src/editor/image-links'

it('keeps shared originals, quoted titles and HTML attributes on moves', () => {
  const source = '![A](<a b.png> "title")\r\n\r\n<img alt="x" src="./a%20b.png?v=1#x" />'
  let result = source
  for (const { from, to, insert } of movedImageChanges(source, '/w/old/d.md', '/w/new/d.md').reverse())
    result = result.slice(0, from) + insert + result.slice(to)
  expect(result).toBe('![A](<../old/a%20b.png> "title")\r\n\r\n<img alt="x" src="../old/a%20b.png?v=1#x" />')
})

it('skips remote, absolute, code and same-folder links', () => {
  const source = '![a](https://example.org) ![b](/abs) `![c](x)`\n\n~~~\n<img src="x">\n~~~'
  expect(movedImageChanges(source, '/w/a.md', '/w/b/a.md')).toEqual([])
  expect(movedImageChanges('![](x)', '/w/a.md', '/w/b.md')).toEqual([])
})
