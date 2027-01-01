import type { WorkspaceQuery, WorkspaceResults } from '../shared/workspace-search'
import startSearch from './workspace-search-worker?nodeWorker'
import { openFileDialog, saveAsDialog } from './file-dialogs'
import type { DocumentSnapshot, SaveAsRequest, SaveConflictChoice } from '../shared/document-version'
import { readDocument, saveConflictCopy, saveDocument } from './document-version'
import type { CloseSaveResult } from '../shared/close-save'
import type { ConflictStrategy } from '../shared/file-transfer'
import { MARKDOWN_EXTENSIONS } from '../shared/file-types'
import type { MarkdownImportResult } from '../shared/markdown-import'
import { createRecoveryStore } from './recovery'
import { app, ipcMain, dialog, BrowserWindow, Menu, shell } from 'electron'
import { 
  writeContent2File, 
  updateContent2File, 
  defaultAppDir, 
  renameFile, 
  removeFile, 
  getFileContent,
  createFolder,
  renameFolder,
  removeFolder,
  moveFileOrFolder,
  copyFile,
  readDirectoryTree,
  readDirectoryLevel,
  createDir,
  checkIfDirExist
} from './local'
import * as path from 'path'
import * as fs from 'fs/promises'
import { existsSync } from 'fs'
import { assetDirectory, assetFileName, localImageError, markdownImagePath, uniqueAssetName, wechatImageError } from '../shared/image-asset'

export function listenForCloseSave(win: BrowserWindow, acknowledge: (id: number, result: CloseSaveResult) => void) {
  const onReply = (event: Electron.IpcMainEvent, id: number, result: CloseSaveResult) => {
    if (event.sender === win.webContents) acknowledge(id, result)
  }
  ipcMain.on('close:result', onReply)
  win.once('closed', () => ipcMain.removeListener('close:result', onReply))
}

export const initIpcMain = () => {
  ipcMain.handle('editor:dictate', ({ sender }) => {
    // The system routes dictation to the first responder in the key window.
    if (process.platform !== 'darwin' || BrowserWindow.getFocusedWindow()?.webContents !== sender || !sender.isFocused())
      return false
    Menu.sendActionToFirstResponder('startDictation:')
    return true
  })

  // 旧版文件操作（保留向后兼容）
  ipcMain.handle('add-post', async (_, { title, content }) => {
    return writeContent2File(defaultAppDir, `${title}.md`, content);
  })

  ipcMain.handle('rename-post', async (_, { originTitle, newTitle }) => {
    return renameFile(defaultAppDir, `${originTitle}.md`, `${newTitle}.md`);
  })

  ipcMain.handle('remove-post', async (_, { title }) => {
    return removeFile(defaultAppDir, `${title}.md`);
  })

  ipcMain.handle('update-post', async (_, { title, content }) => {
    return updateContent2File(defaultAppDir, `${title}.md`, content);
  })

  ipcMain.handle('get-post', async (_, { title }) => {
    return getFileContent(defaultAppDir, `${title}.md`);
  })

  ipcMain.handle('import-post', async (): Promise<MarkdownImportResult> => {
    try {
      const { canceled, filePaths } = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow() as BrowserWindow, {
        title: '选择 Markdown 文件',
        filters: [{ name: 'Markdown', extensions: [...MARKDOWN_EXTENSIONS] }],
        properties: ['openFile']
      })
      if (canceled || !filePaths[0]) return { canceled: true }
      // Check readability before switching workspaces. The normal document loader reads the text.
      const filePath = filePaths[0]
      await fs.access(filePath, fs.constants.R_OK)
      return { canceled: false, filePath }
    }
    catch (error) {
      return { canceled: false, error: String(error) }
    }
  })

  // Keep expensive regular expressions off the event loop. Each window owns one search.
  const searches = new Map<number, ReturnType<typeof startSearch>>()
  ipcMain.handle('workspace-search', ({ sender }, root: string, query: WorkspaceQuery | null) => {
    const id = sender.id
    void searches.get(id)?.terminate()
    if (!query) return
    const worker = startSearch({ workerData: { root, query } })
    searches.set(id, worker)
    return new Promise<WorkspaceResults>((resolve, reject) => {
      const stop = () => { void worker.terminate() }
      const timeout = setTimeout(stop, 30000)
      sender.once('destroyed', stop)
      worker.once('message', resolve)
      worker.once('error', reject)
      worker.once('exit', () => {
        clearTimeout(timeout)
        sender.off('destroyed', stop)
        if (searches.get(id) === worker) searches.delete(id)
        reject(new Error('搜索已中断或超时'))
      })
    })
  })

  // 新版文件树操作
  ipcMain.handle('read-directory-tree', async (_, { workspaceDir, shallow }) => {
    const targetDir = workspaceDir || defaultAppDir;
    return shallow ? readDirectoryLevel(targetDir) : readDirectoryTree(targetDir);
  })

  // 选择工作区文件夹
  ipcMain.handle('select-workspace-folder', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(BrowserWindow.getFocusedWindow() as BrowserWindow, {
      title: '选择工作区文件夹',
      properties: ['openDirectory', 'createDirectory']
    })
    if (canceled || !filePaths.length) return ''
    return filePaths[0]
  })

  ipcMain.handle('create-folder', async (_, { parentPath, folderName }) => {
    return createFolder(parentPath, folderName);
  })

  ipcMain.handle('rename-folder', async (_, { oldPath, newName }) => {
    const dirName = path.dirname(oldPath);
    const newPath = path.join(dirName, newName);
    return renameFolder(oldPath, newPath);
  })

  ipcMain.handle('remove-folder', async (_, { folderPath }) => {
    return removeFolder(folderPath);
  })

  ipcMain.handle('create-file', async (_, { dirPath, fileName, content }) => {
    return writeContent2File(dirPath, fileName, content);
  })

  ipcMain.handle('rename-file', async (_, { filePath, newName }) => {
    const dirName = path.dirname(filePath);
    const oldName = path.basename(filePath);
    return renameFile(dirName, oldName, newName);
  })

  ipcMain.handle('remove-file', async (_, { filePath }) => {
    const dirName = path.dirname(filePath);
    const fileName = path.basename(filePath);
    return removeFile(dirName, fileName);
  })

  ipcMain.handle('read-file', async (_, { filePath, versioned }) => {
    return versioned ? readDocument(filePath) : fs.readFile(filePath, 'utf8')
  })

  ipcMain.handle('read-image-as-base64', async (_, { filePath, uploadRoot }) => {
    try {
      if (uploadRoot !== undefined) {
        filePath = await fs.realpath(filePath)
        const relative = path.relative(await fs.realpath(uploadRoot), filePath)
        if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative))
          throw new Error('不能上传目录之外的图片')
      }
      const stats = await fs.stat(filePath);
      if (uploadRoot !== undefined) {
        const error = wechatImageError({ name: path.basename(filePath), size: stats.size })
        if (error) throw new Error(error)
      }
      
      if (!stats.isFile()) {
        throw new Error(`Not a file: ${filePath}`);
      }
      
      if (stats.size === 0) {
        throw new Error(`File is empty: ${filePath}`);
      }
      
      // 读取文件并转换为 base64
      const buffer = await fs.readFile(filePath);
      const ext = path.extname(filePath).toLowerCase().slice(1);
      
      const mimeTypes: Record<string, string> = {
        'jpg': 'image/jpeg',
        'jpeg': 'image/jpeg',
        'png': 'image/png',
        'gif': 'image/gif',
        'bmp': 'image/bmp',
        'avif': 'image/avif',
        'webp': 'image/webp',
        'svg': 'image/svg+xml',
        'ico': 'image/x-icon'
      };
      
      const mimeType = mimeTypes[ext] || 'image/png';
      const base64 = buffer.toString('base64');
      return `data:${mimeType};base64,${base64}`;
    } catch (error) {
      console.error('Failed to read image:', error);
      throw error;
    }
  })

  // 粘贴 / 拖入的图片保存到文档下的指定目录，返回写进 Markdown 的相对路径
  ipcMain.handle('save-image-asset', async (_, { docPath, fileName, mime, base64, rule }) => {
    if (typeof docPath !== 'string' || !path.isAbsolute(docPath))
      throw new Error('请先打开一篇文档再插入图片')
    if (typeof base64 !== 'string' || !base64)
      throw new Error('图片内容为空')
    const data = Buffer.from(base64.replace(/^data:[^;]+;base64,/, ''), 'base64')
    const error = localImageError({ name: fileName, type: mime, size: data.length })
    if (error) throw new Error(error)
    const relative = assetDirectory(docPath, rule)
    let dir = path.dirname(docPath)
    for (const segment of relative.split('/')) {
      dir = path.join(dir, segment)
      await fs.mkdir(dir, { recursive: true })
      if ((await fs.lstat(dir)).isSymbolicLink()) throw new Error('图片目录不能是符号链接')
    }
    const name = uniqueAssetName(assetFileName(String(fileName ?? ''), String(mime ?? '')), n => existsSync(path.join(dir, n)))
    await fs.writeFile(path.join(dir, name), data, { flag: 'wx' })
    return markdownImagePath(relative, name)
  })

  ipcMain.handle('read-pdf-as-base64', async (_, { filePath }) => {
    try {
      // 检查文件状态
      const stats = await fs.stat(filePath);
      
      if (!stats.isFile()) {
        throw new Error(`Not a file: ${filePath}`);
      }
      
      if (stats.size === 0) {
        throw new Error(`File is empty: ${filePath}`);
      }
      
      // 读取 PDF 文件并转换为 base64
      const buffer = await fs.readFile(filePath);
      const base64 = buffer.toString('base64');
      return `data:application/pdf;base64,${base64}`;
    } catch (error) {
      console.error('Failed to read PDF:', error);
      throw error;
    }
  })

  const recovery = createRecoveryStore(path.join(app.getPath('userData'), 'recovery-drafts'))
  ipcMain.handle('file:open', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return openFileDialog(options => win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options))
  })
  ipcMain.handle('file:save-as', async (event, request: SaveAsRequest) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const result = await saveAsDialog(request, options =>
      win ? dialog.showSaveDialog(win, options) : dialog.showSaveDialog(options))
    if ('filePath' in result)
      await recovery.record(result.filePath, request.content, result.fingerprint, 'saved').catch(console.warn)
    return result
  })

  ipcMain.handle('recovery:list', (_, file) => recovery.list(file))
  ipcMain.handle('recovery:read', (_, file, id) => recovery.read(file, id))
  ipcMain.handle('recovery:discard', (_, file, id) => recovery.discard(file, id))
  ipcMain.handle('recovery:checkpoint', (_, file, content, baseline) =>
    recovery.record(file, content, baseline, 'draft'))
  ipcMain.handle('recovery:prompt', async (event, file) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return 'later'
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      message: `“${path.basename(file)}”有未保存的本地草稿，是否恢复？`,
      detail: '恢复后可手动保存，磁盘上的内容不会立即改变。',
      buttons: ['恢复草稿', '稍后', '丢弃草稿'],
      cancelId: 1,
    })
    return ['restore', 'later', 'discard'][response]
  })

  ipcMain.handle('update-file', async (_, { filePath, content, expected }) => {
    // Recovery storage failure must never block a real save.
    const warn = (error: unknown) => console.warn('Recovery write failed', error)
    if (expected)
      await recovery.record(filePath, content, expected, 'draft').catch(warn)
    if (expected === undefined)
      return updateContent2File(path.dirname(filePath), path.basename(filePath), content)
    let previous: DocumentSnapshot | undefined
    const result = await saveDocument(filePath, content, expected, disk => { previous = disk })
    if (result.ok) {
      if (previous) await recovery.rememberPrevious(filePath, previous).catch(warn)
      await recovery.record(filePath, content, result.fingerprint, 'saved').catch(warn)
    }
    return result
  })

  ipcMain.handle('save-conflict-copy', (_, { filePath, content }) => saveConflictCopy(filePath, content))

  ipcMain.handle('resolve-save-conflict', async (event, { filePath, deleted }): Promise<SaveConflictChoice> => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return 'cancel'
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      message: `“${path.basename(filePath)}”已在外部${deleted ? '删除' : '修改'}`,
      detail: deleted ? '可以另存副本或重新创建原文件。' : '重新加载将放弃本地修改。覆盖磁盘将替换外部修改。另存副本可保留两个版本。',
      buttons: deleted ? ['取消', '另存副本', '重新创建'] : ['取消', '另存副本', '覆盖磁盘', '从磁盘重新加载'],
      defaultId: 1, cancelId: 0,
    })
    return response === 1 ? 'copy' : response === 2 ? 'overwrite' : response === 3 ? 'reload' : 'cancel'
  })

  ipcMain.handle('move-file-or-folder', async (_, { sourcePath, targetPath, strategy }) => {
    return moveFileOrFolder(sourcePath, targetPath, strategy);
  })

  ipcMain.handle('copy-file', async (_, { sourcePath, targetPath, strategy }) => {
    return copyFile(sourcePath, targetPath, strategy);
  })

  ipcMain.handle('resolve-transfer-conflict', async (event, { targetPath, canReplace }): Promise<ConflictStrategy> => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return 'abort'
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      message: `目标位置已存在“${path.basename(targetPath)}”`,
      detail: canReplace ? '替换会删除目标文件或文件夹及其全部内容。' : '请选择保留两者或取消操作。',
      buttons: canReplace ? ['取消', '保留两者', '替换'] : ['取消', '保留两者'],
      defaultId: 0, cancelId: 0,
    })
    return response === 1 ? 'keep-both' : response === 2 ? 'replace' : 'abort'
  })

  // 工作空间相关 API
  ipcMain.handle('create-workspace', async (_, { path: workspacePath }) => {
    try {
      console.log('[IPC] Creating workspace directory:', workspacePath);
      const result = await createDir(workspacePath);
      console.log('[IPC] Create directory result:', result);
      const success = !!result;
      console.log('[IPC] Returning success:', success);
      return success;
    } catch (error) {
      console.error('[IPC] Failed to create workspace:', error);
      return false;
    }
  })

  ipcMain.handle('validate-workspace', async (_, { path: workspacePath }) => {
    try {
      const exists = await checkIfDirExist(workspacePath);
      return exists;
    } catch (error) {
      console.error('Failed to validate workspace:', error);
      return false;
    }
  })

  ipcMain.handle('get-default-workspace-path', async () => {
    return defaultAppDir;
  })

  // Reveal an existing item without executing it, including for non-Markdown files.
  ipcMain.handle('reveal-file-location', async (_, target: unknown) => {
    if (typeof target !== 'string' || !path.isAbsolute(target)) return false
    try {
      const entry = await fs.lstat(target)
      if (!entry.isFile() && !entry.isDirectory() && !entry.isSymbolicLink()) return false
      shell.showItemInFolder(target)
      return true
    }
    catch {
      return false
    }
  })

  // shell.openPath 会“执行”目标（.app / .exe / .command 都会被启动），
  // 因此这里只允许打开目录
  ipcMain.handle('open-workspace-folder', async (_, { path: workspacePath }) => {
    try {
      if (typeof workspacePath !== 'string' || !path.isAbsolute(workspacePath) || !(await checkIfDirExist(workspacePath))) {
        return false;
      }
      // macOS application bundles are directories too. Reveal, never launch.
      if (process.platform === 'darwin' && /\.(app|workflow|bundle|pkg)$/i.test(await fs.realpath(workspacePath))) {
        shell.showItemInFolder(workspacePath)
        return true
      }
      const err = await shell.openPath(workspacePath);
      return !err;
    } catch (error) {
      console.error('Failed to open workspace folder:', error);
      return false;
    }
  })

  // 用系统默认应用打开 PDF（仅限已存在的 .pdf 文件）
  ipcMain.handle('open-pdf-externally', async (_, { filePath }) => {
    try {
      if (typeof filePath !== 'string' || path.extname(filePath).toLowerCase() !== '.pdf') {
        return false;
      }
      const stats = await fs.stat(filePath);
      if (!stats.isFile()) return false;
      const err = await shell.openPath(filePath);
      return !err;
    } catch (error) {
      console.error('Failed to open PDF externally:', error);
      return false;
    }
  })

  // 更新窗口标题
  ipcMain.handle('set-window-title', async (event, { title }) => {
    const win = BrowserWindow.fromWebContents(event.sender) ?? BrowserWindow.getFocusedWindow();
    if (win && typeof title === 'string') {
      win.setTitle(title);
    }
  })
}
