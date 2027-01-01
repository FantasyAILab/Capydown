// After pnpm build, run with playwright-core on the Node module path:
// node scripts/dev/writing-bench.cjs [out-directory]
// Each build uses a fresh profile and only touches an isolated test workspace.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { tmpdir } = require('node:os')
const { join, resolve } = require('node:path')
const { _electron } = require('playwright-core')

const main = resolve(process.argv[2] || 'out', 'main/index.cjs')
const content = '# 春天的信\n\n今天试着把窗户打开。\n\n' + Array.from({ length: 350 }, (_, i) =>
  '## 段落 ' + i + '\n\n这是中文输入的测试段落。**写作**时，我希望没有打断，保持自己的节奏。').join('\n\n')

async function run(dir, folder, file, setup) {
  const start = Date.now()
  const app = await _electron.launch({
    executablePath: require('electron'),
    args: [main],
    env: { ...process.env, CAPYDOWN_E2E: '1', CAPYDOWN_USER_DATA: dir },
  })
  try {
    const page = await app.firstWindow()
    page.setDefaultTimeout(15000)
    await page.waitForFunction(() => !document.querySelector('#lb-splash') && document.querySelector('.lb-app-ready'))
    const ready = Date.now() - start
    if (setup) {
      await page.evaluate(({ folder, file }) => {
        localStorage.setItem('__workspace_state', JSON.stringify({
          workspaces: [{ id: 'w', path: folder, name: '稿件' }], currentWorkspaceId: 'w', recentWorkspaceIds: ['w'],
        }))
        localStorage.setItem('lb-last-file:' + folder, file)
      }, { folder, file })
      return
    }

    await page.waitForFunction(() => window.__lbEditor?.getValue().startsWith('# 春天'))
    await page.waitForFunction(() => {
      const el = window.__lbEditor.view.contentDOM
      const r = el.getBoundingClientRect()
      return el.isContentEditable && el.contains(document.elementFromPoint(r.left + 50, Math.max(140, r.top + 80)))
    })
    const clickable = Date.now() - start
    await page.waitForTimeout(700)
    // Synchronous CodeMirror dispatch only. This excludes IME and browser paint.
    const input = await page.evaluate(() => {
      const view = window.__lbEditor.view
      const times = []
      view.dispatch({ selection: { anchor: view.state.doc.line(3).to } })
      for (let i = 0; i < 40; i++) {
        const t = performance.now()
        view.dispatch(view.state.replaceSelection('文'), { userEvent: 'input.type' })
        times.push(performance.now() - t)
      }
      times.sort((a, b) => a - b)
      return { p50: times[20], p95: times[37] }
    })
    return { ready, clickable, ...input }
  }
  finally { await app.close() }
}

async function measure() {
  const dir = fs.mkdtempSync(join(tmpdir(), 'capydown-bench-'))
  try {
    const folder = join(dir, '稿件')
    const file = join(folder, '01 新稿.md')
    fs.mkdirSync(folder)
    fs.writeFileSync(file, content)
    fs.writeFileSync(join(folder, '02 旧稿.md'), '# 第二篇\n\n旅途')
    await run(dir, folder, file, true)
    const rows = []
    for (let i = 0; i < 3; i++) {
      rows.push(await run(dir, folder, file, false))
      assert.equal(fs.readFileSync(file, 'utf8'), content.replace('打开。', '打开。' + '文'.repeat(40)))
      fs.writeFileSync(file, content)
    }
    console.log(content.length, 'characters, timings in milliseconds')
    console.table(rows)
  }
  finally { fs.rmSync(dir, { recursive: true, force: true }) }
}

measure().catch(error => {
  console.error(error)
  process.exitCode = 1
})
