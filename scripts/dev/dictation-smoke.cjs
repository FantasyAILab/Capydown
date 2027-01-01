// After pnpm build, with playwright-core on NODE_PATH:
// node scripts/dev/dictation-smoke.cjs
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { _electron } = require('playwright-core')

const content = '# 听写测试\n\n结尾'
async function exercise(log, page) {
  await page.waitForFunction(() => window.__lbEditor?.getValue().startsWith('# 听写'))
  await page.bringToFront()
  const mic = page.getByRole('button', { name: '语音输入', exact: true })
  const select = head => page.evaluate(head => {
    const view = window.__lbEditor.view
    view.focus()
    view.dispatch({ selection: { anchor: window.__lbEditor.getValue().indexOf('\n\n') + 1, head } })
  }, head)
  const actions = () => fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : []
  const cursor = content.indexOf('\n\n') + 1
  await select(cursor + 2)
  await mic.click()
  await page.getByText('请先点击要插入文字的位置', { exact: false }).waitFor()
  assert.deepEqual(actions(), [])
  await select(cursor)
  await mic.click()
  await page.getByText('若未开始听写', { exact: false }).waitFor()
  assert.deepEqual(actions(), ['startDictation:'])
  await page.keyboard.insertText('今天想写一个故事。')
  const value = () => page.evaluate(() => window.__lbEditor.getValue())
  const expected = content.replace('\n\n', '\n今天想写一个故事。\n')
  assert.equal(await value(), expected)
  const button = name => page.getByRole('button', { name, exact: true })
  await button('保留原文').click()
  assert.deepEqual(actions(), ['startDictation:'])
  await page.evaluate(() => window.__lbEditor.undo())
  assert.equal(await value(), content)
  await select(cursor)
  await mic.click()
  await page.keyboard.insertText('今天想写一个故事。')
  await button('AI 整理').click()
  await button('采用 Markdown').waitFor()
  assert.deepEqual(actions(), ['startDictation:', 'startDictation:', '今天想写一个故事。'])
  assert.equal(await value(), expected)
  await button('采用 Markdown').click()
  assert.equal(await value(), content.replace('\n\n', '\n- [ ] 写一个故事\n'))
  await page.evaluate(() => window.__lbEditor.undo())
  assert.equal(await value(), expected)
  await page.evaluate(() => window.__lbEditor.undo())
  await select(cursor)
  await mic.click()
  await page.keyboard.insertText('今天想写一个故事。')
  await button('AI 整理').click()
  await button('重新整理').waitFor()
  assert.equal(await value(), expected)
  await button('重新整理').click()
  await button('采用 Markdown').waitFor()
  await page.evaluate(() => window.__lbEditor.view.dispatch({ changes: { from: 0, insert: 'x' } }))
  await button('采用 Markdown').waitFor({ state: 'detached' })
  await page.evaluate(() => window.__lbEditor.undo())
  assert.equal(await value(), expected)
  return expected
}

async function main() {
  const dir = fs.mkdtempSync(join(tmpdir(), 'capydown-dictation-'))
  const folder = join(dir, '稿件')
  const file = join(folder, '听写测试.md')
  const log = join(dir, 'actions.txt')
  const entry = join(dir, 'main.cjs')
  let app
  try {
    fs.mkdirSync(folder)
    fs.writeFileSync(file, content)
    assert.equal(process.platform, 'darwin')
    // Stub system dictation and AI. Keep audio and network access out of this test.
    fs.writeFileSync(entry, `
      require('electron').Menu.sendActionToFirstResponder = action =>
        require('node:fs').appendFileSync(${JSON.stringify(log)}, action + '\\n')
      const { ipcMain } = require('electron')
      const handle = ipcMain.handle.bind(ipcMain)
      let requests = 0
      ipcMain.handle = (channel, handler) => {
        if (channel === 'ai:get-service-config') return handle(channel, () => ({ model: 'mock' }))
        if (channel === 'ai:generate-text') return handle(channel, (_, { prompt }) => {
          require('node:fs').appendFileSync(${JSON.stringify(log)}, prompt + '\\n')
          return ++requests === 2 ? '' : '- [ ] 写一个故事'
        })
        return handle(channel, handler)
      }
      require(${JSON.stringify(resolve('out/main/index.cjs'))})
    `)
    app = await _electron.launch({
      executablePath: require('electron'),
      args: [entry],
      env: { ...process.env, CAPYDOWN_E2E: '1', CAPYDOWN_USER_DATA: dir },
    })
    const page = await app.firstWindow()
    page.setDefaultTimeout(20000)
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
    const expected = await exercise(log, page)
    await page.keyboard.press('Meta+s')
    await page.getByText('已保存', { exact: true }).waitFor()
    assert.equal(fs.readFileSync(file, 'utf8'), expected)
    assert.deepEqual(errors, [])
    console.log('Dictation, raw text, AI scope, preview, retry, invalidation, undo and save passed.')
  }
  finally {
    if (app) app.process().kill()
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
