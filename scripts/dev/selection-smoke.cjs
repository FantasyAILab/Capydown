// After pnpm build, with playwright-core on NODE_PATH:
// node scripts/dev/selection-smoke.cjs [path-to-packaged-executable]
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { _electron } = require('playwright-core')

const table = '| 名称 | 备注 |\n| ---- | --- |\n| 西红柿 | 较长说明 |\n| 苹果 | 水果 |'
const image = '![风景](logo.png)'
const content = ['# 混排测试', '前一段 **加粗文字** 旁边是[链接](https://example.org)与 `code` 尾部。', table,
  '下一段我可以重写这些文字。', image, '图片之后的内容。'].join('\n\n')

async function exercise(page) {
  page.setDefaultTimeout(12000)
  await page.waitForFunction(() => window.__lbEditor?.getValue().startsWith('# 混排'))
  await page.evaluate(() => window.__lbEditor.focus())
  await page.waitForFunction(() => document.querySelector('.cm-lp-image img')?.naturalWidth)
  // Let the native window finish opening. During the transition Chromium
  // can interleave an unpressed mousemove with Playwright's pointer stream.
  await page.waitForFunction(() => !document.querySelector('#lb-splash') && document.querySelector('.lb-app-ready'))
  await page.waitForTimeout(450)
  const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const value = () => page.evaluate(() => window.__lbEditor.getValue())
  const selection = () => page.evaluate(() => window.__lbEditor.getSelection())
  const point = (needle, offset = 0) => page.evaluate(([needle, offset]) => {
    const view = window.__lbEditor.view
    const from = view.state.doc.toString().indexOf(needle)
    if (from === -1) throw new Error('Missing text ' + needle)
    const box = view.coordsAtPos(from + offset, offset === needle.length ? -1 : 1)
    return [box.left + 0.5, (box.top + box.bottom) / 2]
  }, [needle, offset])
  async function drag(a, b) {
    await page.mouse.move(...a)
    await page.mouse.down()
    await page.mouse.move(...b, { steps: 14 })
    await page.mouse.up()
    await settle()
  }
  async function reset() {
    await page.mouse.click(...await point('下一段', 6))
    await settle()
  }
  async function rewrite(expected) {
    await page.keyboard.insertText('新稿')
    await settle()
    assert.equal(await value(), expected)
    await page.evaluate(() => window.__lbEditor.undo())
    await settle()
    assert.equal(await value(), content)
    await reset()
  }

  await settle()
  await reset()
  await drag(await point('前一段', 1), await point('尾部', 2))
  assert.equal(await page.evaluate(() => getSelection().toString()), '一段 加粗文字 旁边是链接与 code 尾部')
  assert.equal(await page.locator('.cm-selectionLayer, .cm-cursorLayer').count(), 0)
  for (const word of ['加粗文字', '链接', 'code']) {
    await reset()
    await drag(await point(word), await point(word, word.length))
    assert.equal(await selection(), word)
    await rewrite(content.replace(word, '新稿'))
  }
  for (const reverse of [false, true]) {
    const a = await point('前一段', 1)
    const b = await point('较长说明', 2)
    await drag(reverse ? b : a, reverse ? a : b)
    const selected = content.slice(content.indexOf('一段'), content.indexOf(table) + table.length)
    assert.equal(await selection(), selected)
    assert.equal(await page.locator('.cm-lp-table-row.cm-lp-table-selected').count(), 3)
    await rewrite(content.replace(selected, '新稿'))
  }
  await drag(await point('较长说明', 1), await point('较长说明', 3))
  assert.equal(await selection(), '长说')
  await rewrite(content.replace('长说', '新稿'))
  await page.mouse.click(...await point('西红柿', 3))
  await page.keyboard.press('ArrowRight')
  assert.equal(await page.evaluate(() => window.__lbEditor.view.state.selection.main.head), content.indexOf('较长说明'))
  await page.keyboard.press('ArrowLeft')
  assert.equal(await page.evaluate(() => window.__lbEditor.view.state.selection.main.head), content.indexOf('西红柿') + 3)

  await drag(await point('西红柿', 1), await point('水果', 1))
  assert.equal(await page.locator('.cm-lp-table-row-has-selection').count(), 2)
  await page.evaluate(() => window.__lbEditor.exec('bold'))
  assert.equal(await value(), content.replace(/西红柿|较长说明|苹果|水果/g, '**$&**'))
  await page.evaluate(() => window.__lbEditor.undo())
  assert.equal(await value(), content)
  await reset()

  await drag(await point('西红柿', 1), await point('水果', 1))
  await rewrite(content.replace('西红柿', '').replace('较长说明', '').replace('苹果', '').replace('水果', '新稿'))

  const img = page.locator('.cm-image-controls img').first()
  await img.click()
  await settle()
  assert.equal(await selection(), image)
  assert.equal(await page.locator('.cm-image-selected').count(), 1)
  assert.equal(await page.locator('.cm-lp-image-src').count(), 0)
  await rewrite(content.replace(image, '新稿'))
  await drag(await point('下一段', 2), await point('图片之后', 2))
  assert.equal(await selection(), content.slice(content.indexOf('下一段') + 2, content.indexOf('图片之后') + 2))
  assert.equal(await page.locator('.cm-lp-image-src').count(), 0)
  await reset()
  const box = await img.boundingBox()
  await drag([box.x + box.width / 2, box.y + box.height / 2], await point('图片之后', 2))
  assert.equal(await selection(), image + '\n\n图片')
  await reset()
  await img.dblclick()
  await settle()
  assert.equal(await page.locator('.cm-lp-image-src').count(), 1)
  await reset()
  assert.equal(await value(), content)
  await img.hover()
  await page.locator('.cm-image-toolbar [title="宽度 50%"]').click()
  await settle()
  await img.click({ position: { x: 12, y: 45 } })
  await settle()
  assert.match(await selection(), /^<img [^>]*width: 50%/)
  await page.evaluate(() => window.__lbEditor.undo())
  await settle()
  assert.equal(await value(), content)
  await reset()

  const wrapped = '中文排版与混合内容 English 123 '.repeat(8)
  await page.evaluate(text => window.__lbEditor.loadDocument(text), wrapped)
  await settle()
  await drag(await point(wrapped, 3), await point(wrapped, 119))
  assert.equal(await selection(), wrapped.slice(3, 119))
  await page.keyboard.insertText('正文')
  assert.equal(await value(), wrapped.slice(0, 3) + '正文' + wrapped.slice(119))
  await page.evaluate(() => window.__lbEditor.undo())
  assert.equal(await value(), wrapped)

  // A real HTML grid can occupy much more screen space than its source
  // lines. Use the rendered glyphs as the mouse target, not posAtCoords.
  const picture = '<img src="logo.png" alt="截图" />'
  const caption = '这是说明文字'
  const html = [
    '<table>', '<tr>', '<td>' + picture + '<br/><sub>' + caption + '</sub></td>',
    '<td>' + picture + '</td>', '</tr>', '</table>', '', '表格之后的普通正文。', '', table,
  ].join('\n')
  await page.evaluate(text => window.__lbEditor.loadDocument(text), html)
  await page.waitForFunction(() => document.querySelector('.cm-lp-html-cell img:not(.cm-widgetBuffer)')?.naturalWidth)
  await settle()
  const glyph = (word, offset) => page.evaluate(([word, offset]) => {
    const view = window.__lbEditor.view
    const { node, offset: i } = view.domAtPos(view.state.doc.toString().indexOf(word) + offset)
    const range = document.createRange()
    range.setStart(node, i)
    range.collapse(true)
    const rect = range.getBoundingClientRect()
    return [rect.left + 0.5, rect.top + rect.height / 2]
  }, [word, offset])
  await drag(await glyph('普通正文', 1), await glyph('较长说明', 2))
  assert.equal(await selection(), html.slice(html.indexOf('普通正文') + 1))
  await drag(await glyph(caption, 2), await glyph(caption, 5))
  assert.equal(await selection(), '说明文')
  await page.evaluate(() => window.__lbEditor.exec('bold'))
  assert.equal(await value(), html.replace('说明文', '<strong>说明文</strong>'))
  await page.keyboard.insertText('新图注')
  assert.equal(await value(), html.replace('说明文', '<strong>新图注</strong>'))
  await page.evaluate(() => window.__lbEditor.undo())
  assert.equal(await value(), html.replace('说明文', '<strong>说明文</strong>'))
  await page.evaluate(() => window.__lbEditor.undo())
  await settle()
  const cell = page.locator('.cm-lp-html-cell').first()
  const screenshot = cell.locator('.cm-image-controls img')
  await screenshot.click()
  assert.equal(await selection(), picture)
  for (const label of ['宽度 50%', '恢复原始大小']) {
    await screenshot.hover()
    await cell.getByTitle(label).click()
    await settle()
    if (label === '宽度 50%') assert.match(await value(), /width: 50%/)
  }
  assert.equal(await value(), html)

  // Raw Markdown must still permit character selection inside a delimiter.
  await page.evaluate(text => {
    window.__lbEditor.setSourceMode(true)
    window.__lbEditor.loadDocument(text)
    window.__lbEditor.focus()
  }, content)
  await settle()
  await drag(await point('前一段', 1), await point('较长说明', 1))
  assert.equal(await selection(), content.slice(content.indexOf('一段'), content.indexOf('较长说明') + 1))
}

async function main() {
  const dir = fs.mkdtempSync(join(tmpdir(), 'capydown-selection-'))
  const folder = join(dir, '稿件')
  const file = join(folder, '选区测试.md')
  const packaged = process.argv[2]
  let app
  try {
    fs.mkdirSync(folder)
    fs.writeFileSync(file, content)
    fs.copyFileSync('build/icons/64x64.png', join(folder, 'logo.png'))
    app = await _electron.launch({
      executablePath: packaged || require('electron'),
      args: packaged ? [] : [resolve('out/main/index.cjs')],
      env: { ...process.env, CAPYDOWN_E2E: '1', CAPYDOWN_USER_DATA: dir },
    })
    const page = await app.firstWindow()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.waitForFunction(() => !document.querySelector('#lb-splash') && document.querySelector('.lb-app-ready'))
    await page.evaluate(({ folder, file }) => {
      localStorage.setItem('__workspace_state', JSON.stringify({
        workspaces: [{ id: 'w', path: folder, name: '稿件' }], currentWorkspaceId: 'w', recentWorkspaceIds: ['w'],
      }))
      localStorage.setItem('lb-last-file:' + folder, file)
    }, { folder, file })
    await page.reload()
    await exercise(page)
    assert.deepEqual(errors, [])
    console.log('Mixed selection, replacement, formatting and undo passed.')
  }
  finally {
    if (app) await app.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
