// After pnpm build, with playwright-core on NODE_PATH:
// node scripts/dev/file-location-smoke.cjs [path-to-packaged-executable]
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { _electron } = require('playwright-core')

async function exercise(app, page, project, file, sibling) {
  // Exercise the actual preload and IPC handlers without replacing a user's
  // clipboard or opening a Finder window for the temporary test directory.
  await app.evaluate(({ shell, clipboard }) => {
    global.actions = []
    shell.showItemInFolder = path => { global.actions.push(['show', path]) }
    shell.openPath = async path => { global.actions.push(['open', path]); return '' }
    clipboard.writeText = text => { global.actions.push(['copy', text]) }
  })
  const lastAction = () => app.evaluate(() => global.actions.at(-1))
  const directory = join(project, '..')
  const row = target => page.locator('.node-name').and(page.getByTitle(target, { exact: true }))
  const menu = page.locator('.lb-location-menu')
  async function show(button, target, keyboard = false) {
    if (keyboard) await button.press('Shift+F10')
    else await button.click({ button: 'right' })
    await menu.waitFor()
    await page.waitForFunction(() => {
      const el = document.querySelector('.lb-location-menu')
      return el && !el.getAnimations().some(a => a.playState === 'running')
    })
    assert.equal(await menu.locator('.lb-path').textContent(), target)
    assert.ok(await menu.evaluate(el => {
      const r = el.getBoundingClientRect()
      return r.x >= 0 && r.y >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1
    }), 'menu clipped by window edge')
  }
  async function choose(name) {
    await menu.getByRole('menuitem', { name, exact: true }).click()
    await menu.waitFor({ state: 'hidden' })
  }
  await show(row(sibling), sibling)
  await choose('复制相对路径')
  assert.deepEqual(await lastAction(), ['copy', '项目 A/README.md'])
  assert.equal(await page.locator('.lb-docname').textContent(), 'README.zh-CN')
  await show(row(sibling), sibling, true)
  await choose('复制完整路径')
  assert.deepEqual(await lastAction(), ['copy', sibling])
  await show(row(file), file)
  await choose(/在访达中显示|在文件管理器中显示/)
  assert.deepEqual(await lastAction(), ['show', file])
  assert.equal(await page.evaluate(path => window.$api.revealFileLocation(path), file + '.missing'), false)
  await show(row(project), project)
  await choose(/在访达中打开|在文件管理器中打开/)
  assert.deepEqual(await lastAction(), ['open', project])
  await row(file).press('ArrowLeft')
  assert.ok(await row(project).evaluate(el => el === document.activeElement))
  await page.keyboard.press('ArrowLeft')
  await row(file).waitFor({ state: 'hidden' })
  await page.keyboard.press('ArrowRight')
  await row(file).waitFor()
  await page.keyboard.press('ArrowRight')
  assert.ok(await row(sibling).evaluate(el => el === document.activeElement))

  await row(sibling).click()
  await page.waitForFunction(() => window.__lbEditor.getValue().includes('Other file'))
  await page.locator('.search-input').fill('ZZZ')
  const tab = page.locator('nav .name').and(page.getByTitle(file, { exact: true }))
  await show(tab, file)
  await choose('在文件树中定位')
  await row(file).waitFor()
  assert.equal(await page.locator('.search-input').inputValue(), '')
  assert.equal(await page.locator('.lb-docname').textContent(), 'README')
  await row(project).click()
  await page.locator('.lb-statusbar [aria-label="侧边栏"]').click()
  await page.locator('.lb-sidebar:not(.is-open)').waitFor({ state: 'attached' })
  await show(page.locator('.lb-docname'), sibling)
  await choose('在文件树中定位')
  await page.locator('.lb-sidebar.is-open').waitFor()
  await row(sibling).waitFor()
  assert.equal(await row(sibling).getAttribute('aria-current'), 'true')
  await row(join(directory, 'README.md')).click()
  await page.waitForFunction(() => window.__lbEditor.getValue().includes('Root'))
  const names = await page.locator('nav .name').allTextContents()
  assert.ok(names.includes('README · 项目 A') && names.includes('README · 稿件'))

  await page.getByRole('button', { name: '工作区操作' }).click()
  await page.getByRole('menuitem', { name: '复制工作区路径' }).click()
  assert.deepEqual(await lastAction(), ['copy', directory])

  await show(row(file), file)
  await choose('新建文件')
  const input = page.getByPlaceholder('文件名', { exact: true })
  await input.fill('同级新稿')
  await input.press('Enter')
  await row(join(project, '同级新稿.md')).waitFor()
  assert.ok(fs.existsSync(join(project, '同级新稿.md')))
}

async function main() {
  const dir = fs.mkdtempSync(join(tmpdir(), 'capydown-location-'))
  const folder = join(dir, '稿件')
  const project = join(folder, '项目 A')
  const file = join(project, 'README.zh-CN.md')
  const sibling = join(project, 'README.md')
  const packaged = process.argv[2]
  let app
  try {
    fs.mkdirSync(project, { recursive: true })
    fs.writeFileSync(file, '# 我的中文稿')
    fs.writeFileSync(sibling, '# Other file')
    fs.writeFileSync(join(folder, 'README.md'), '# Root')
    for (let index = 0; index < 24; index++) fs.mkdirSync(join(folder, 'aaa-' + index))
    app = await _electron.launch({
      executablePath: packaged || require('electron'),
      args: packaged ? [] : [resolve('out/main/index.cjs')],
      env: { ...process.env, CAPYDOWN_E2E: '1', CAPYDOWN_USER_DATA: dir },
    })
    const page = await app.firstWindow()
    page.setDefaultTimeout(15000)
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
    await page.waitForFunction(() => window.__lbEditor?.getValue().includes('我的中文稿') && !document.querySelector('#lb-splash'))
    await exercise(app, page, project, file, sibling)
    assert.deepEqual(errors, [])
    console.log('File tree, inactive tab, keyboard menu, shell IPC and sibling creation passed.')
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
