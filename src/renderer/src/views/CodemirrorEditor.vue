<script setup lang="ts">
/**
 * 主工作台（Typora 式）：
 *   标题栏 ─ 侧边栏（文件 / 大纲）─ 单栏实时预览编辑器 ─ 可开关的公众号预览面板
 * 所有操作都通过 runCommand(id) 进入：菜单、快捷键、命令面板共用一套命令表（src/shared/commands.ts）。
 */
import type { PngOptions } from '../../../shared/png-options'
import PngOptionsDialog from '@renderer/components/workbench/PngOptionsDialog.vue'
import type { PdfOptions } from '../../../shared/pdf-options'
import PdfOptionsDialog from '@renderer/components/workbench/PdfOptionsDialog.vue'
import WorkspaceSearch from '@renderer/components/workbench/WorkspaceSearch.vue'
import { workspaceSelection } from '@renderer/editor/workspace-match'
import type { WorkspaceMatch } from '../../../shared/workspace-search'
import { EditorView } from '@codemirror/view'
import { batchImages } from '@renderer/editor/image-batch'
import { isWritableDocument } from '../../../shared/file-types'
import type { PaletteItem, PaletteMode } from '@renderer/components/workbench/CommandPalette.vue'
import type { FileNode } from '@renderer/types'
import CssEditor from '@renderer/components/CodemirrorEditor/CssEditor.vue'
import FileTreePanel from '@renderer/components/CodemirrorEditor/FileTreePanel.vue'
import RightSlider from '@renderer/components/CodemirrorEditor/RightSlider.vue'
import CommandPalette from '@renderer/components/workbench/CommandPalette.vue'
import InsertMenu from '@renderer/components/workbench/InsertMenu.vue'
import OutlinePanel from '@renderer/components/workbench/OutlinePanel.vue'
import SelectionToolbar from '@renderer/components/workbench/SelectionToolbar.vue'
import SidebarActions from '@renderer/components/workbench/SidebarActions.vue'
import DictationPanel from '@renderer/components/workbench/DictationPanel.vue'
import StatusBar from '@renderer/components/workbench/StatusBar.vue'
import { useTabs } from '@renderer/stores/tabs'
import DocumentTabs from '@renderer/components/workbench/DocumentTabs.vue'
import ReadingPane from '@renderer/components/workbench/ReadingPane.vue'
import TitleBar from '@renderer/components/workbench/TitleBar.vue'
import ProofreadPanel from '@renderer/components/workbench/ProofreadPanel.vue'
import WeChatPanel from '@renderer/components/workbench/WeChatPanel.vue'
import { loadedTick, useDocument } from '@renderer/composables/useDocument'
import { useOpenWith } from '@renderer/composables/useOpenWith'
import { ImageQueue } from '@renderer/editor/image-queue'
import { dropInsertion, openDroppedMarkdown, planFileDrop } from '@renderer/editor/file-drop'
import { bindProofreadEditor, useProofread } from '@renderer/composables/useProofread'
import { useWeChatCopy } from '@renderer/composables/useWeChatCopy'
import { computeTextStats, extractOutline, type FormatCommand, MarkdownEditor } from '@renderer/editor'
import { OutlineSync } from '@renderer/editor/outline'
import { documentAnchorLine, resolveDocumentLink } from '@renderer/editor/document-links'
import { runTableCommand, tableContext } from '@renderer/editor/table-commands'
import { tableActionFor, type TableAvailability, type TableCommand } from '../../../shared/table-actions'
import { useDisplayStore, useStore, useWorkspaceStore } from '@renderer/stores'
import { useFileTreeStore } from '@renderer/stores/fileTree'
import { useWorkbenchStore } from '@renderer/stores/workbench'
import { toBase64 } from '@renderer/utils'
import emitter from '@renderer/utils/event'
import { uploadDocumentImage } from '@renderer/utils/upload-document-image'
import fileApi, { imageError } from '@renderer/utils/image-transfer'
import { copyFilePath, revealLocation } from '@renderer/utils/file-location'
import { loadLocalImage } from '@renderer/utils/local-image'
import { type MermaidTheme, renderMermaid } from '@renderer/utils/mermaid'
import * as path from 'path-browserify'
import { APP_DISPLAY_NAME } from '../../../shared/brand'
import { markAppReady } from '@renderer/utils/boot'
import { acceleratorFor, APP_COMMANDS, COMMAND_MAP, formatAccelerator, matchShortcut, parseAccelerator } from '../../../shared/commands'

const UploadImgDialog = defineAsyncComponent(() => import('@renderer/components/CodemirrorEditor/UploadImgDialog.vue'))
const InsertFormDialog = defineAsyncComponent(() => import('@renderer/components/CodemirrorEditor/InsertFormDialog.vue'))
const store = useStore()
const display = useDisplayStore()
const fileTree = useFileTreeStore()
const workspace = useWorkspaceStore()
const wb = useWorkbenchStore()
const doc = useDocument()
const { openExternalFile } = useOpenWith()
const { copy: copyToWeChat, renderWeChatHtml } = useWeChatCopy()

const isMac = /Mac/i.test(navigator.userAgent)
const editorHost = ref<HTMLElement>()
const mainEl = ref<HTMLElement>()
const insertMenu = ref<InstanceType<typeof InsertMenu>>()
/** 给浮动工具栏 / 插入菜单用的编辑器引用（editor 变量本身不是响应式的） */
const editorRef = shallowRef<MarkdownEditor | null>(null)
const wechatPanel = ref<InstanceType<typeof WeChatPanel>>()
let editor: MarkdownEditor | null = null
const tabs = useTabs()
const reference = shallowRef<{ path: string, text: string }>()
let comparing = 0

function stopComparing() {
  comparing++
  reference.value = undefined
}

async function compare(path: string) {
  if (!editor || !isWritableDocument(path)) return
  const token = ++comparing
  try {
    const text = path === wb.docPath ? editor.getValue() : (await fileTree.readFileContent(path)).content
    if (token !== comparing) return
    wb.wechatOpen = false
    reference.value = { path, text }
  }
  catch { toast.error('无法读取对照文档') }
}

const tableActions = shallowRef<TableAvailability | null>(null)

function updateTableActions(): void {
  tableActions.value = editor && store.currentFileType === 'markdown' && !wb.sourceMode
    ? tableContext(editor.view.state)?.can ?? null
    : null
}

// ------------------------------------------------------------------ 编辑器里的图片 / 表格 / mermaid

function resolveImage(src: string): string | Promise<string> {
  const docFile = store.currentFilePath || wb.docPath
  return loadLocalImage(src, docFile ? path.dirname(docFile) : fileTree.currentWorkspacePath)
}

async function openEditorLink(href: string): Promise<void> {
  if (/^(https?:|mailto:)/i.test(href)) {
    window.open(href, '_blank', 'noopener')
    return
  }
  const origin = wb.docPath
  const target = resolveDocumentLink(href, origin, fileTree.currentWorkspacePath)
  if (!target) {
    toast.info('无法在当前工作区打开这个链接')
    return
  }
  if (target.path !== origin && !await doc.openPath(target.path, true)) {
    if (wb.docPath === origin)
      toast.info('未找到链接指向的文件或文件夹')
    return
  }
  if (target.fragment && editor && wb.docPath === target.path) {
    const line = documentAnchorLine(editor.view.state, target.fragment)
    if (line !== undefined)
      editor.scrollToLine(line)
    else
      toast.info(`未找到锚点 #${target.fragment}`)
  }
}

function onDocumentLink(href: unknown) {
  if (typeof href === 'string')
    void openEditorLink(href)
}

const mermaidTheme = computed<MermaidTheme>(() => wb.effectiveTheme === 'marvel'
  ? 'marvel' : wb.effectiveTheme === 'night' ? 'dark' : 'light')
watch(mermaidTheme, theme => editor?.setMermaidTheme(theme))

// ------------------------------------------------------------------ 派生信息：预览、大纲、字数

const outlineSync = new OutlineSync()
const refreshAll = useDebounceFn(() => {
  if (!editor || editor.view.composing)
    return
  if (wb.wechatOpen)
    store.editorRefresh()
  const text = editor.getValue()
  wb.stats = computeTextStats(text)
  wb.outline = extractOutline(text)
  updateActiveHeading()
}, 250)

function updateActiveHeading() {
  if (editor) wb.activeHeading = outlineSync.resolve(wb.outline, editor)
}

let selectionFrame = 0
function onSelectionChange() {
  outlineSync.cursor()
  cancelAnimationFrame(selectionFrame)
  selectionFrame = requestAnimationFrame(() => {
    if (!editor)
      return
    updateTableActions()
    const sel = editor.somethingSelected() ? editor.getSelection() : ''
    wb.selectionStats = sel ? computeTextStats(sel) : null
    updateActiveHeading()
  })
}

// Ignore just the scroll event generated by the opposite pane. The browser
// rounds scrollTop, so read it back after each programmatic move.
let previewTop = 0
let editorTop: number | undefined
function scrollFromPreview() {
  const el = wechatPanel.value?.scroller
  if (!editor || !wb.wechatOpen || !el || previewTop === el.scrollTop) return
  previewTop = el.scrollTop
  const range = el.scrollHeight - el.clientHeight
  if (range <= 0) return
  cancelAnimationFrame(scrollFrame)
  const target = editor.view.scrollDOM
  target.scrollTop = previewTop / range * (target.scrollHeight - target.clientHeight)
  editorTop = target.scrollTop
}

let scrollFrame = 0
function onScroll() {
  outlineSync.scroll()
  if (editorTop !== undefined && editorTop === editor?.view.scrollDOM.scrollTop) {
    editorTop = undefined
    updateActiveHeading()
    return
  }
  syncViewport()
}

function syncViewport() {
  editorTop = undefined
  cancelAnimationFrame(scrollFrame)
  scrollFrame = requestAnimationFrame(() => {
    if (!editor)
      return
    updateActiveHeading()
    // 公众号预览跟随编辑区滚动
    const el = wechatPanel.value?.scroller
    if (wb.wechatOpen && el) {
      el.scrollTop = editor.scrollRatio() * (el.scrollHeight - el.clientHeight)
      previewTop = el.scrollTop
    }
  })
}

watch(loadedTick, async () => {
  showPublishDialog.value = false
  historyOpen.value = false
  wb.outline = []
  onSelectionChange()
  await nextTick()
  refreshAll()
})

// ------------------------------------------------------------------ 图片上传（粘贴 / 拖入 / 对话框）

function beforeUpload(file: File) {
  const error = imageError(file)
  if (error) {
    toast.error(error)
    return false
  }
  const imgHost = localStorage.getItem(`imgHost`) || `default`
  localStorage.setItem(`imgHost`, imgHost)
  const config = localStorage.getItem(`${imgHost}Config`)
  if (!(imgHost === `default` || config)) {
    toast.error(`请先配置 ${imgHost} 图床参数`)
    return false
  }
  return true
}

function reportImageError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  toast.error(message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
}

const imageQueue = new ImageQueue(
  path => wb.docPath === path ? editor?.view : undefined,
  doc.finishInactiveImage,
  reportImageError,
)

function imageTransfer(file: File, docPath: string) {
  const folder = wb.imageFolder
  const host = localStorage.getItem('imgHost') || 'default'
  return async () => {
    const content = await toBase64(file)
    if (host === 'default')
      return window.$api.saveImageAsset(docPath, file.name, file.type, content, folder)
    if (host !== localStorage.getItem('imgHost')) throw new Error('图床已切换，请重新上传')
    return fileApi.fileUpload(content, file)
  }
}

function uploadImage(file: File) {
  const path = wb.docPath
  if (!editor || !isWritableDocument(path) || editor.view.state.readOnly) {
    toast.error('请先打开一篇 Markdown 文档再插入图片')
    return
  }
  if (!beforeUpload(file)) return
  display.toggleShowUploadImgDialog(false)
  return imageQueue.enqueue(path, file.name, imageTransfer(file, path))
}

function onPasteFiles(files: File[]) {
  files.forEach(uploadImage)
  return true
}

function onFileDragOver(evt: DragEvent) {
  if (isTextView.value && evt.dataTransfer?.types.some(type => type === 'Files' || type === 'nodepath'))
    evt.preventDefault()
}

function onDropFiles(evt: DragEvent) {
  if (!editor || !evt.dataTransfer) return false
  const { view } = editor
  const plan = planFileDrop(evt.dataTransfer, {
    document: wb.docPath,
    workspace: fileTree.currentWorkspacePath,
    readOnly: view.state.readOnly,
    treeNode: path => fileTree.findNodeByPath(fileTree.fileTree, path),
  })
  if (!plan) return false

  const { links, images, folders, markdown } = plan
  if (links.length || images.length) {
    const pos = view.posAtCoords({ x: evt.clientX, y: evt.clientY }, false)
    view.dispatch(dropInsertion(view.state, pos, links))
    view.focus()
  }
  const tick = loadedTick.value
  // Complete imports in the original document before opening a dropped Markdown file.
  const imports = images.map(uploadImage)
  if (folders.length) {
    imports.push(Promise.all(folders).then(async (handles) => {
      if (loadedTick.value !== tick) return
      const paths = plan.folderPaths.filter((dir, i) => dir && handles[i]?.kind === 'directory')
      if (paths.length) await uploadMarkdownImages(paths)
      else toast.error('无法读取拖入的文件夹')
    }))
  }
  void Promise.all(imports).then(async () => {
    if (loadedTick.value === tick)
      await openDroppedMarkdown(markdown, doc.flushSave, openExternalFile)
  }).catch(error => toast.error(String(error)))
  return true
}

function dropOnEmptyEditor(evt: DragEvent) {
  if (onDropFiles(evt)) evt.preventDefault()
}

async function uploadMarkdownImages(folders?: string[]) {
  const docPath = wb.docPath
  if (!editor || !isWritableDocument(docPath) || editor.view.state.readOnly) return
  const host = localStorage.getItem('imgHost')
  if (!host || host === 'default' || !localStorage.getItem(host + 'Config')) {
    toast.error('请先在「上传图片」中选择并配置云端图床')
    return
  }
  const scope = folders ? '拖入目录中被当前文档引用的' : '当前文档引用的'
  if (!window.confirm('将' + scope + '本地图片上传到 ' + host + ' 并更新链接？')) return
  const tick = loadedTick.value
  const view = editor.view
  const active = () => editor?.view === view && wb.docPath === docPath && loadedTick.value === tick
  const workspace = fileTree.currentWorkspacePath
  const result = await batchImages(view, active, src => uploadDocumentImage(src, docPath, workspace, host, folders))
  if (!result) {
    toast.info('文档已切换，未替换图片链接')
    return
  }
  const summary = '上传成功 ' + result.succeeded + ' 张，失败 ' + result.failed + ' 张'
  if (result.failed) toast.warning(summary + '，失败的图片保留原链接')
  else toast.success(summary)
}

// ------------------------------------------------------------------ 发布 / 发布前校对

const HistoryDialog = defineAsyncComponent(() => import('@renderer/components/workbench/HistoryDialog.vue'))
const historyOpen = ref(false)
async function openHistory() {
  if (!editor || !isWritableDocument(wb.docPath)) {
    toast.info('请先打开 Markdown 文档')
    return
  }
  const path = wb.docPath
  if (await doc.flushSave() && path === wb.docPath && !wb.dirty)
    historyOpen.value = true
}

const PublishDialog = defineAsyncComponent(() => import('@renderer/components/PublishDialog.vue'))
const showPublishDialog = ref(false)
const publishContent = ref('')
const proofread = useProofread()
bindProofreadEditor(() => editor, () => wb.docPath)

function startProofread() {
  showPublishDialog.value = false
  proofread.start()
}

// ------------------------------------------------------------------ 命令面板

const searching = ref(false)

async function openMatch(path: string, match: WorkspaceMatch) {
  const root = fileTree.currentWorkspacePath
  searching.value = false
  if (!await doc.flushSave() || fileTree.currentWorkspacePath !== root) return
  if (!await doc.openPath(path)) {
    toast.info('无法打开搜索结果，请刷新文件树后重试')
    return
  }
  await nextTick()
  if (!editor || wb.docPath !== path) return
  const selection = workspaceSelection(editor.view.state.doc, match)
  if (selection)
    editor.view.dispatch({ selection, effects: EditorView.scrollIntoView(selection.anchor, { y: 'center' }) })
  else
    toast.info('文件已更改，请重新搜索')
  editor.focus()
}

const palette = reactive({ open: false, mode: 'files' as PaletteMode, hasSelection: false })

function openPalette(mode: PaletteMode) {
  if (palette.open && palette.mode === mode) {
    palette.open = false
    return
  }
  palette.hasSelection = !!editor?.somethingSelected()
  palette.mode = mode
  palette.open = true
}

const canDictate = computed(() => (isMac || /Windows/i.test(navigator.userAgent))
  && store.currentFileType === 'markdown' && isWritableDocument(wb.docPath))

const dictationPanel = ref<InstanceType<typeof DictationPanel> | null>(null)
let shownDictationHint = false
async function dictate() {
  // Allow the command palette to close before restoring the insertion point.
  await nextTick()
  if (!canDictate.value || !editor || editor.view.state.readOnly || historyOpen.value) {
    toast.info('请先打开可编辑的 Markdown 文档')
    return
  }
  const { view } = editor
  if (!view.state.selection.main.empty || view.state.selection.ranges.length > 1) {
    toast.info('请先点击要插入文字的位置，以免覆盖选中的内容')
    return
  }
  view.focus()
  if (!view.hasFocus || view.composing) return
  dictationPanel.value?.start()
  if (!isMac) {
    toast.info('按 Win + H 开始语音输入，说完后点击系统麦克风停止')
    return
  }
  try {
    if (await window.$api.startDictation()) {
      if (!shownDictationHint) {
        shownDictationHint = true
        toast.info('若未开始听写，请在「系统设置 → 键盘」中开启听写')
      }
      return
    }
  }
  catch { /* Offer the system shortcut below. */ }
  toast.error('未能启动听写，请在编辑区按系统听写快捷键')
}

const paletteCommands = computed<PaletteItem[]>(() => APP_COMMANDS
  .filter((c) => {
    if (c.id === 'edit.dictate') return canDictate.value
    const table = tableActionFor(c.id)
    return c.palette !== false && (!table || tableActions.value?.[table])
  })
  .map(c => ({
    id: c.id,
    label: c.label,
    group: c.category,
    shortcut: acceleratorFor(c, isMac) ? formatAccelerator(acceleratorFor(c, isMac)!, isMac) : undefined,
  })))

function onPaletteRun(id: string) {
  runCommand(id)
}

function onPaletteOpenFile(node: FileNode) {
  doc.openNode(node)
}

// ------------------------------------------------------------------ 命令

const renaming = ref(false)

async function renameCurrent(name: string) {
  if (!wb.docPath) return
  const node = fileTree.findNodeByPath(fileTree.fileTree, wb.docPath) ?? doc.fileNode(wb.docPath)
  if (!await doc.flushSave()) return
  const oldPath = node.path
  const result = await fileTree.renameNode(node, name)
  if (result) {
    doc.pathChanged(oldPath, result)
    const fresh = fileTree.findNodeByPath(fileTree.fileTree, result)
    if (fresh)
      fileTree.selectNode(fresh)
  }
}

function locateFile(path: string) {
  if (!path) {
    toast.info('请先打开文件')
    return
  }
  if (narrow.value) {
    stopComparing()
    wb.wechatOpen = false
  }
  wb.focusMode = false
  wb.sidebarTab = 'files'
  wb.sidebarOpen = true
  nextTick(() => emitter.emit('reveal-file', path))
}

function toggleSidebarTab(tab: 'files' | 'outline') {
  if (narrow.value) {
    stopComparing()
    wb.wechatOpen = false
  }
  else if (wb.sidebarOpen && wb.sidebarTab === tab) {
    wb.sidebarOpen = false
    return
  }
  wb.sidebarTab = tab
  wb.sidebarOpen = true
}

// ------------------------------------------------------------------ 导出 HTML / PDF / Word / PNG

const exporting = ref(false)
const showPdfOptions = ref(false)
const showPngOptions = ref(false)
async function exportDocument(...[format, options]: ['html' | 'docx' | 'print'] | ['pdf', PdfOptions?] | ['png', PngOptions?]) {
  if (!editor || store.currentFileType === 'image' || store.currentFileType === 'pdf') {
    toast.error('请先打开一篇 Markdown 文档')
    return
  }
  if (exporting.value)
    return
  exporting.value = true
  const markdown = editor.getValue()
  const docPath = store.currentFilePath || wb.docPath || undefined
  const title = wb.docName || '未命名'
  const label = format === 'docx' ? 'Word' : format.toUpperCase()
  try {
    let result: { canceled?: boolean, filePath?: string, filePaths?: string[], error?: string, warnings?: string[] }
    const document = {
      markdown,
      theme: wb.effectiveTheme === 'newsprint' ? 'newsprint' : 'github',
      baseDir: docPath ? path.dirname(docPath) : fileTree.currentWorkspacePath,
      title,
    } as const
    const { buildPngHtml, buildPrintHtml, buildStandaloneHtml, renderWordDiagrams } = await import('@renderer/utils/export-document')
    switch (format) {
      case 'print': {
        const print = await window.$api.printDocument(await buildPrintHtml(document))
        if (print.error) toast.error(`打印失败：${print.error}`)
        return
      }
      case 'png': {
        if (!options) {
          showPngOptions.value = true
          return
        }
        const wechat = options.layout === 'wechat' ? await renderWeChatHtml() : undefined
        if (wechat === '') throw new Error('无法生成公众号预览')
        result = await window.$api.exportPng(await buildPngHtml(document, wechat), options, docPath, title)
        break
      }
      case 'pdf':
        if (!options) {
          showPdfOptions.value = true
          return
        }
        result = await window.$api.exportPdf(await buildPrintHtml(document), docPath, title, options)
        break
      case 'html':
        result = await window.$api.exportHtml(await buildStandaloneHtml(document), docPath, title)
        break
      case 'docx':
        result = await window.$api.exportDocx(markdown, docPath, title, await renderWordDiagrams(markdown))
        break
    }
    if (result.canceled)
      return
    if (result.error || !result.filePath) {
      toast.error(`导出 ${label} 失败：${result.error || '未知错误'}`)
      return
    }
    const filePath = result.filePath
    if (result.warnings?.length) {
      toast.warning(`Word 导出有 ${result.warnings.length} 处内容已简化`, {
        description: [...new Set(result.warnings)].slice(0, 4).join('；'),
        duration: 10000,
      })
    }
    const summary = result.filePaths && result.filePaths.length > 1
      ? `已导出 ${result.filePaths.length} 张 PNG 图片`
      : `已导出 ${label}：${path.basename(filePath)}`
    toast.success(summary, {
      duration: 6000,
      action: { label: isMac ? '在访达中显示' : '在文件夹中显示', onClick: () => window.$api.showExportedFile(filePath) },
    })
  }
  catch (error: any) {
    toast.error(`导出 ${label} 失败：${error?.message || error}`)
  }
  finally {
    exporting.value = false
  }
}

const FORMAT_COMMANDS: Record<string, FormatCommand> = {
  'para.h1': 'h1',
  'para.h2': 'h2',
  'para.h3': 'h3',
  'para.h4': 'h4',
  'para.h5': 'h5',
  'para.h6': 'h6',
  'para.paragraph': 'paragraph',
  'para.codeBlock': 'codeBlock',
  'para.quote': 'quote',
  'para.ol': 'ol',
  'para.ul': 'ul',
  'para.task': 'task',
  'para.hr': 'hr',
  'fmt.bold': 'bold',
  'fmt.italic': 'italic',
  'fmt.strike': 'strike',
  'fmt.code': 'code',
  'fmt.link': 'link',
  'fmt.image': 'image',
}

function runCommand(id: string) {
  if (historyOpen.value) return
  const table = tableActionFor(id)
  if (table) {
    if (editor && store.currentFileType === 'markdown' && !wb.sourceMode)
      runTableCommand(editor.view, table)
    return
  }
  const fmt = FORMAT_COMMANDS[id]
  if (fmt) {
    if (editor && isWritableDocument(wb.docPath))
      editor.exec(fmt)
    return
  }
  switch (id) {
    case 'file.new': emitter.emit('new-file'); break
    case 'file.open': void doc.openFile(); break
    case 'file.history': void openHistory(); break
    case 'file.saveAs': void doc.saveAs(); break
    case 'file.quickOpen': openPalette('files'); break
    case 'app.commandPalette': openPalette('commands'); break
    case 'file.save': {
      if (!isWritableDocument(wb.docPath)) break
      const tick = loadedTick.value
      const path = wb.docPath
      doc.flushSave(true).then(ok => ok && tick === loadedTick.value && path === wb.docPath && toast.success('已保存', { duration: 1200 }))
      break
    }
    case 'file.rename': renaming.value = !!wb.docPath; break
    case 'file.reveal': void revealLocation(wb.docPath); break
    case 'file.locate': locateFile(wb.docPath); break
    case 'file.copyPath': void copyFilePath(wb.docPath); break
    case 'file.copyRelativePath': void copyFilePath(wb.docPath, fileTree.currentWorkspacePath); break
    case 'file.import': store.importMarkdownContent(); break
    case 'file.exportMd': store.exportEditorContent2MD(); break
    case 'file.exportHtml': exportDocument('html'); break
    case 'file.print': exportDocument('print'); break
    case 'file.exportPng': exportDocument('png'); break
    case 'file.exportPdf': exportDocument('pdf'); break
    case 'file.exportDocx': exportDocument('docx'); break
    case 'file.closeWorkspace':
      void doc.changeWorkspace(null)
      break
    case 'app.settings': store.isOpenRightSlider = !store.isOpenRightSlider; break

    case 'edit.undo': editor?.undo(); break
    case 'edit.redo': editor?.redo(); break
    case 'edit.workspaceSearch':
      palette.open = false
      searching.value = true
      return
    case 'edit.dictate': void dictate(); return
    case 'edit.find': editor?.openSearch(); break
    case 'edit.format': store.formatContent(); break

    case 'para.table': display.toggleShowInsertFormDialog(true); break
    case 'fmt.uploadImages': void uploadMarkdownImages().catch(reportImageError); break
    case 'fmt.uploadImage': display.toggleShowUploadImgDialog(true); break

    case 'view.tabs': wb.tabsVisible = !wb.tabsVisible; break
    case 'view.compare': reference.value ? stopComparing() : void compare(wb.docPath); break
    case 'view.sourceMode': wb.sourceMode = !wb.sourceMode; break
    case 'view.sidebar':
      if (narrow.value) {
        stopComparing()
        wb.wechatOpen = false
        wb.sidebarOpen = true
      }
      else wb.sidebarOpen = !wb.sidebarOpen
      break
    case 'view.outline': toggleSidebarTab('outline'); break
    case 'view.files': toggleSidebarTab('files'); break
    case 'view.focus': wb.focusMode = !wb.focusMode; break
    case 'view.typewriter': wb.typewriterMode = !wb.typewriterMode; break
    case 'view.spellcheck': wb.spellcheck = !wb.spellcheck; break
    case 'view.statusBar': wb.statusBarVisible = !wb.statusBarVisible; break
    case 'view.wechat': wb.wechatOpen = !wb.wechatOpen; break

    case 'theme.github': wb.setTheme('github'); break
    case 'theme.newsprint': wb.setTheme('newsprint'); break
    case 'theme.night': wb.setTheme('night'); break
    case 'theme.marvel': wb.setTheme('marvel'); break
    case 'theme.followSystem': wb.followSystem = !wb.followSystem; break
    case 'theme.toggleDark': wb.toggleDark(); break
    case 'theme.articleStyle':
      wb.wechatOpen = true
      store.isOpenRightSlider = true
      break
    case 'theme.customCss':
      wb.wechatOpen = true
      if (!display.isShowCssEditor)
        display.toggleShowCssEditor()
      setTimeout(() => store.cssEditor?.refresh(), 50)
      break

    case 'wechat.copy': void copyToWeChat(); break
    case 'wechat.publish':
      if (!isWritableDocument(wb.docPath)) return
      publishContent.value = editor?.getValue() ?? ''
      showPublishDialog.value = true
      break

    case 'ai.proofread': startProofread(); break
  }
  if (id !== 'file.rename' && !id.startsWith('file.') && !palette.open)
    editor?.focus()
}

// 快捷键：在捕获阶段统一处理，阻止默认行为后菜单不会再重复触发
const SHORTCUTS = APP_COMMANDS.filter(c => acceleratorFor(c, isMac)).map(c => ({ id: c.id, spec: parseAccelerator(acceleratorFor(c, isMac)!) }))
const lastHandled = new Map<string, number>()

function onKeydown(e: KeyboardEvent) {
  if (historyOpen.value || e.isComposing || e.keyCode === 229)
    return
  if (e.ctrlKey && e.key === 'Tab' && !e.altKey && !e.metaKey && !palette.open
    && !(e.target as HTMLElement | null)?.closest('[role="dialog"]')) {
    e.preventDefault()
    openPalette('files')
    return
  }
  const hit = SHORTCUTS.find(s => matchShortcut(e, s.spec, isMac))
  if (!hit)
    return
  const cmd = COMMAND_MAP[hit.id]
  const target = e.target as HTMLElement | null
  const inEditor = !!(editor && target && editor.view.dom.contains(target))
  const inOtherInput = !inEditor && !!target?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]')
  // 对话框 / 输入框里的编辑快捷键（撤销、加粗…）交给原生处理
  if (inOtherInput && (cmd.editor || hit.id === 'file.save'))
    return
  if (cmd.editor && !editor)
    return
  e.preventDefault()
  e.stopPropagation()
  lastHandled.set(hit.id, Date.now())
  runCommand(hit.id)
}

function onMenuCommand(id: unknown) {
  if (typeof id !== 'string')
    return
  // 同一个快捷键既被页面处理又被菜单触发时，忽略菜单那一次
  if (Date.now() - (lastHandled.get(id) ?? 0) < 400)
    return
  // 焦点在对话框输入框里时，菜单的撤销 / 重做作用于输入框，其余编辑命令忽略
  const cmd = COMMAND_MAP[id]
  const active = document.activeElement as HTMLElement | null
  const inOtherInput = !!active && !(editor && editor.view.dom.contains(active)) && !!active.closest('input, textarea, [contenteditable="true"]')
  if (cmd?.editor && inOtherInput) {
    if (id === 'edit.undo' || id === 'edit.redo')
      document.execCommand(id === 'edit.undo' ? 'undo' : 'redo')
    return
  }
  runCommand(id)
}

// ------------------------------------------------------------------ 状态同步

watch(() => wb.editorStyle, () => editor?.view.requestMeasure(), { flush: 'post' })
watch(() => wb.sourceMode, (on) => {
  editor?.setSourceMode(on)
  updateTableActions()
})
watch(() => wb.focusMode, on => editor?.setFocusMode(on))
watch(() => wb.typewriterMode, on => editor?.setTypewriterMode(on))
watch(() => wb.spellcheck, on => editor?.setSpellcheck(on))

watch(() => wb.menuState, state => window.$api.updateMenuState?.(JSON.parse(JSON.stringify(state))), { immediate: true, deep: true })

watch(() => [wb.docName, workspace.currentWorkspace?.name] as const, ([name, ws]) => {
  window.$api.setWindowTitle(name ? `${name}${ws ? ` — ${ws}` : ''}` : (ws ? `${ws} — ${APP_DISPLAY_NAME}` : APP_DISPLAY_NAME))
}, { immediate: true })

// Leave the user's sidebar preference intact when a narrow window has two panes.
const { width: windowWidth } = useWindowSize()
const narrow = computed(() => {
  const available = windowWidth.value - wb.sidebarWidth - (display.isShowCssEditor ? 360 : 0)
  return (wb.wechatOpen && available < 436 + 360) || (!!reference.value && available < 720)
})
const sidebarVisible = computed(() => wb.sidebarOpen && !narrow.value)

// 打开公众号预览时立刻同步一次滚动位置
watch(() => wb.wechatOpen, async (open) => {
  if (open) {
    stopComparing()
    await store.editorRefresh()
    setTimeout(syncViewport, 260)
  }
})

// 新工作区先清除旧文档；根目录和编辑器就绪后恢复该工作区的文档。
watch(() => fileTree.currentWorkspacePath, () => { stopComparing(); doc.resetDocument() }, { flush: 'sync' })
watch([editorRef, () => fileTree.readyWorkspaceRevision], ([ed]) => {
  if (ed && !wb.docPath && fileTree.readyWorkspace && fileTree.readyWorkspace === fileTree.currentWorkspacePath)
    void doc.openInitial().finally(markAppReady)
})

// 侧边栏拖拽调宽
const resizing = ref(false)
function startResize(e: MouseEvent) {
  resizing.value = true
  const startX = e.clientX
  const startW = wb.sidebarWidth
  const move = (ev: MouseEvent) => {
    wb.sidebarWidth = Math.max(200, Math.min(420, startW + ev.clientX - startX))
  }
  const up = () => {
    resizing.value = false
    document.removeEventListener('mousemove', move)
    document.removeEventListener('mouseup', up)
  }
  document.addEventListener('mousemove', move)
  document.addEventListener('mouseup', up)
}

// ------------------------------------------------------------------ 图片 / PDF 文件预览

const imageBase64 = ref('')
const pdfBase64 = ref('')
watch([() => store.currentFilePath, () => store.currentFileType], async ([p, type], _, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  imageBase64.value = ''
  pdfBase64.value = ''
  try {
    if (type === 'image' && p) {
      const data = await window.$api.readImageAsBase64(p)
      if (current) imageBase64.value = data
    }
    else if (type === 'pdf' && p) {
      const data = await window.$api.readPdfAsBase64(p)
      if (current) pdfBase64.value = data
    }
  }
  catch (error: any) {
    if (current) toast.error(`无法加载文件：${error?.message || '未知错误'}`)
  }
}, { immediate: true })

function openPdfExternally() {
  window.$api.openPdfExternally(store.currentFilePath)
}

const isTextView = computed(() => store.currentFileType !== 'image' && store.currentFileType !== 'pdf')

// ------------------------------------------------------------------ 生命周期

onMounted(() => {
  editor = new MarkdownEditor({
    parent: editorHost.value!,
    preview: { resolveImage, renderMermaid, mermaidTheme: mermaidTheme.value },
    onDocChange: () => {
      doc.markDirty()
      refreshAll()
    },
    onSelectionChange,
    onScroll,
    onPasteFiles,
    onDropFiles,
    openLink: openEditorLink,
    onContextMenu: (ctx) => {
      updateTableActions()
      const available = tableActions.value
      window.$api.showEditorContextMenu?.(available
        ? { ...ctx, tableActions: (Object.keys(available) as TableCommand[]).filter(id => available[id]) }
        : ctx)
    },
    onInsertButton: anchor => insertMenu.value?.show(anchor),
  })
  editorRef.value = markRaw(editor)
  store.editor = markRaw(editor) as any
  // 端到端测试钩子：只在开发模式或 CAPYDOWN_E2E=1 启动时暴露
  if (import.meta.env.DEV || window.$api?.isE2E)
    (window as any).__lbEditor = editor
  editor.setSourceMode(wb.sourceMode)
  editor.setFocusMode(wb.focusMode)
  editor.setTypewriterMode(wb.typewriterMode)
  editor.setSpellcheck(wb.spellcheck)
  refreshAll()

  window.addEventListener('keydown', onKeydown, true)
  emitter.on('command', onMenuCommand)
  emitter.on('open-document-link', onDocumentLink)
  emitter.on('publish:open-dialog', () => runCommand('wechat.publish'))
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown, true)
  cancelAnimationFrame(scrollFrame)
  cancelAnimationFrame(selectionFrame)
  emitter.off('command', onMenuCommand)
  emitter.off('open-document-link', onDocumentLink)
  emitter.off('publish:open-dialog')
  editor?.destroy()
  editor = null
  editorRef.value = null
  delete (window as any).__lbEditor
  store.editor = null
})

</script>

<template>
  <div class="lb-app container" :class="{ 'is-resizing': resizing }">
    <aside class="lb-sidebar" :inert="!sidebarVisible" :class="{ 'is-open': sidebarVisible }" :style="{ width: sidebarVisible ? `${wb.sidebarWidth}px` : '0px' }">
      <div class="lb-sidebar-inner" :style="{ width: `${wb.sidebarWidth}px` }">
        <div class="lb-sidebar-drag draggable-area" />
        <div class="lb-sidebar-tabs">
          <button :class="{ 'is-active': wb.sidebarTab === 'files' }" @click="wb.sidebarTab = 'files'">
            文件
          </button>
          <button :class="{ 'is-active': wb.sidebarTab === 'outline' }" @click="wb.sidebarTab = 'outline'">
            大纲
          </button>
        </div>
        <FileTreePanel v-show="wb.sidebarTab === 'files'" />
        <OutlinePanel v-show="wb.sidebarTab === 'outline'" @jump="line => editor?.scrollToLine(line)" />
        <SidebarActions @run="runCommand" />
      </div>
      <div v-if="sidebarVisible" class="lb-sidebar-resizer" @mousedown.prevent="startResize" />
    </aside>

    <div class="lb-column">
      <TitleBar
        v-model:renaming="renaming"
        :class="{ 'has-traffic-lights': !sidebarVisible }"
        @rename="renameCurrent"
        @locate="locateFile"
        @history="runCommand('file.history')"
        @export-png="runCommand('file.exportPng')"
        @toggle-wechat="runCommand('view.wechat')"
      />

      <DocumentTabs v-if="wb.tabsVisible && tabs.items.length > 1 && !wb.focusMode" @compare="compare" @locate="locateFile" />
      <div class="lb-body">
        <main ref="mainEl" class="lb-main" @dragover="onFileDragOver">
          <div
            v-show="isTextView" ref="editorHost" class="lb-editor" :style="wb.editorStyle"
            @compositionend="refreshAll()"
            @wheel.passive="outlineSync.scroll(true)"
            @touchmove.passive="outlineSync.scroll(true)"
            @pointerdown.capture="$event.target === editorRef?.view.scrollDOM && outlineSync.scroll(true)"
          />
          <SelectionToolbar v-if="isWritableDocument(wb.docPath)" :editor="editorRef" :container="mainEl" @run="runCommand" />
          <InsertMenu ref="insertMenu" :editor="editorRef" @run="runCommand" />

          <div v-if="store.currentFileType === 'image'" class="lb-file-view">
            <img v-if="imageBase64" :src="imageBase64" :alt="wb.docName">
            <p class="lb-file-caption">
              {{ store.currentFilePath.split('/').pop() }}
            </p>
          </div>

          <div v-if="store.currentFileType === 'pdf'" class="lb-file-view is-pdf">
            <iframe v-if="pdfBase64" :src="pdfBase64" />
            <button class="lb-link-btn" @click="openPdfExternally">
              在系统中打开
            </button>
          </div>

          <div v-if="!wb.docPath && isTextView" class="lb-empty" @drop="dropOnEmptyEditor">
            <p class="lb-empty-title">
              没有打开的文档
            </p>
            <p class="lb-empty-actions">
              <button @click="runCommand('file.new')">
                新建文件 <kbd>{{ isMac ? '⌘N' : 'Ctrl+N' }}</kbd>
              </button>
              <button @click="runCommand('file.open')">
                打开文件 <kbd>{{ isMac ? '⌘O' : 'Ctrl+O' }}</kbd>
              </button>
              <button @click="runCommand('file.quickOpen')">
                快速打开 <kbd>{{ isMac ? '⇧⌘O' : 'Ctrl+Shift+O' }}</kbd>
              </button>
            </p>
          </div>

          <DictationPanel v-if="canDictate" ref="dictationPanel" :editor="editorRef" :path="wb.docPath" :tick="loadedTick" :history-open="historyOpen" />
          <StatusBar :can-dictate="canDictate" @dictate="runCommand('edit.dictate')" :sidebar-visible="sidebarVisible" @save="runCommand('file.save')" @toggle-sidebar="runCommand('view.sidebar')" @toggle-source="runCommand('view.sourceMode')" @open-settings="runCommand('app.settings')" />
        </main>

        <ReadingPane v-if="reference" :key="reference.path + comparing" v-bind="reference" :theme="mermaidTheme" @close="stopComparing" />
        <WeChatPanel ref="wechatPanel" @scroll-preview="scrollFromPreview" @resize-preview="syncViewport" @publish="runCommand('wechat.publish')" />
        <ProofreadPanel />
        <CssEditor class="lb-side-panel" />
        <RightSlider />
      </div>
    </div>

    <UploadImgDialog v-if="display.isShowUploadImgDialog" @upload-image="uploadImage" />
    <InsertFormDialog v-if="display.isShowInsertFormDialog" />
    <PngOptionsDialog v-if="showPngOptions" @close="showPngOptions = false" @confirm="exportDocument('png', $event)" />
    <PdfOptionsDialog v-if="showPdfOptions" @close="showPdfOptions = false" @confirm="exportDocument('pdf', $event)" />

    <AlertDialog v-model:open="store.isOpenConfirmDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>提示</AlertDialogTitle>
          <AlertDialogDescription>
            此操作将丢失本地自定义样式，是否继续？
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction @click="store.resetStyle()">
            确认
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <HistoryDialog
      v-if="historyOpen && editorRef"
      :path="wb.docPath"
      :editor="editorRef"
      @close="historyOpen = false"
    />

    <WorkspaceSearch
      v-if="searching"
      :root="fileTree.currentWorkspacePath"
      :flush-save="doc.flushSave"
      @close="searching = false"
      @choose="openMatch"
    />

    <CommandPalette
      v-model="palette.open"
      :mode="palette.mode"
      :commands="paletteCommands"
      :recent-files="doc.recentFiles.value"
      :current-path="wb.docPath"
      @open-file="onPaletteOpenFile"
      @run="onPaletteRun"
    />

    <PublishDialog v-if="showPublishDialog" :key="wb.docPath" v-model="showPublishDialog" :path="wb.docPath" :content="publishContent" @proofread="startProofread" />

  </div>
</template>

<style scoped>
.lb-app {
  height: 100vh;
  width: 100vw;
  max-width: none;
  padding: 0;
  display: flex;
  background: var(--lb-bg);
  color: var(--lb-fg);
  font-family: var(--lb-ui-font);
  overflow: hidden;
}

.lb-app.is-resizing {
  cursor: col-resize;
  user-select: none;
}

.lb-column {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.lb-body {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
}

/* 侧边栏 */
.lb-sidebar {
  position: relative;
  flex-shrink: 0;
  overflow: hidden;
  background: var(--lb-sidebar-bg);
  transition: width 0.22s ease;
}

.lb-sidebar-drag {
  height: 38px;
  flex-shrink: 0;
}

.lb-sidebar.is-open {
  border-right: 1px solid var(--lb-border);
}

.is-resizing .lb-sidebar {
  transition: none;
}

.lb-sidebar-inner {
  height: 100%;
  display: flex;
  flex-direction: column;
}

/* Typora 式文字标签：文件 / 大纲，当前项加深并带一条细下划线 */
.lb-sidebar-tabs {
  display: flex;
  justify-content: center;
  gap: 22px;
  margin: 0 12px 8px;
  border-bottom: 1px solid var(--lb-border);
}

.lb-sidebar-tabs button {
  position: relative;
  height: 28px;
  padding: 0 2px;
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--lb-faint);
  border: none;
  background: transparent;
  cursor: pointer;
  transition: color 0.15s;
}

.lb-sidebar-tabs button:hover {
  color: var(--lb-fg);
}

.lb-sidebar-tabs button.is-active {
  color: var(--lb-fg-strong);
  font-weight: 600;
}

.lb-sidebar-tabs button.is-active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 1.5px;
  background: var(--lb-fg-strong);
}

.lb-sidebar-resizer {
  position: absolute;
  top: 0;
  right: -3px;
  width: 6px;
  height: 100%;
  cursor: col-resize;
  z-index: 10;
}

/* 主编辑区 */
.lb-main {
  position: relative;
  flex: 1;
  min-width: 0;
  background: var(--lb-bg);
}

.lb-side-panel {
  flex-shrink: 0;
  background: var(--lb-bg);
  border-left: 1px solid var(--lb-border);
}

.lb-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  background: var(--lb-bg);
  color: var(--lb-muted);
}

.lb-empty-title {
  font-size: 15px;
  color: var(--lb-fg);
}

.lb-empty-actions {
  display: flex;
  gap: 10px;
}

.lb-empty-actions button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 12px;
  font-size: 13px;
  border-radius: 7px;
  border: 1px solid var(--lb-border-strong);
  background: var(--lb-bg);
  color: var(--lb-fg);
  cursor: pointer;
}

.lb-empty-actions button:hover {
  background: var(--lb-hover);
}

.lb-empty-actions kbd {
  font-family: var(--lb-ui-font);
  font-size: 11px;
  color: var(--lb-faint);
}

.lb-file-view {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 40px;
  overflow: auto;
}

.lb-file-view img {
  max-width: 100%;
  max-height: calc(100% - 40px);
  object-fit: contain;
  border-radius: 6px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.12);
}

.lb-file-view.is-pdf iframe {
  width: 100%;
  flex: 1;
  border: none;
  border-radius: 6px;
  background: #fff;
}

.lb-file-caption {
  font-size: 12px;
  color: var(--lb-muted);
}

.lb-link-btn {
  font-size: 12px;
  text-decoration: underline;
  text-underline-offset: 3px;
  color: var(--lb-link);
  background: none;
  border: none;
  cursor: pointer;
}
</style>
