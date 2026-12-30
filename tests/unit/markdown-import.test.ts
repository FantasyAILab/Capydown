import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useOpenWith } from '../../src/renderer/src/composables/useOpenWith'

const { toast, doc, editor } = vi.hoisted(() => ({
  toast: { success: vi.fn(), error: vi.fn() },
  doc: { openPath: vi.fn(), changeWorkspace: vi.fn() },
  editor: { setValue: vi.fn() },
}))
vi.mock('vue-sonner', () => ({ toast }))
vi.mock('@renderer/composables/useDocument', () => ({ useDocument: () => doc }))
vi.mock('@renderer/stores', () => ({
  useStore: () => ({ editor }),
  useWorkspaceStore: () => ({ currentWorkspace: { path: '/A' }, findOrAddWorkspace: async () => ({ id: 'B' }) }),
}))
vi.mock('@renderer/stores/fileTree', () => ({
  useFileTreeStore: () => ({ currentWorkspacePath: '/A', rootNodes: vi.fn() }),
}))
vi.mock('@renderer/stores/workbench', () => ({ useWorkbenchStore: () => ({ docPath: '/A/edited.md' }) }))

describe('Markdown import', () => {
  const api = { importPost: vi.fn(), resolveOpenTarget: vi.fn() }
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('window', { $api: api })
    vi.stubGlobal('localStorage', { setItem: vi.fn() })
  })
  afterEach(() => {
    expect(editor.setValue).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('leaves the current document alone on cancel', async () => {
    api.importPost.mockResolvedValue({ canceled: true })
    await useOpenWith().importMarkdownContent()
    expect(api.resolveOpenTarget).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.error).not.toHaveBeenCalled()
  })

  it('reports read errors without opening anything', async () => {
    api.importPost.mockResolvedValue({ canceled: false, error: 'denied' })
    await useOpenWith().importMarkdownContent()
    expect(api.resolveOpenTarget).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('denied'))
    expect(toast.success).not.toHaveBeenCalled()
  })

  it.each([true, false])('only announces success when opening the separate file succeeds (%s)', async (ok) => {
    const file = '/A/empty.md'
    api.importPost.mockResolvedValue({ canceled: false, filePath: file })
    api.resolveOpenTarget.mockResolvedValue({ workspace: '/A', file })
    doc.openPath.mockResolvedValue(ok)
    await useOpenWith().importMarkdownContent()
    expect(doc.openPath).toHaveBeenCalledWith(file)
    expect(toast.success).toHaveBeenCalledTimes(Number(ok))
  })

  it('stops when pending edits cannot be saved before a workspace switch', async () => {
    const file = '/B/new.md'
    api.importPost.mockResolvedValue({ canceled: false, filePath: file })
    api.resolveOpenTarget.mockResolvedValue({ workspace: '/B', file, switchWorkspace: true })
    doc.changeWorkspace.mockResolvedValue(false)
    await useOpenWith().importMarkdownContent()
    expect(doc.changeWorkspace).toHaveBeenCalledWith('B')
    expect(doc.openPath).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
  })
})
