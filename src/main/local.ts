/**
 * 本地文件处理
 */

import type { ConflictStrategy } from '../shared/file-transfer'
import { saveDocument } from './document-version'
import { transferNode } from './file-transfer'
import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';
import { getStore, setStore } from './store';
import { pickDefaultAppDir } from './user-data-migration';
import DEFAULT_DOCUMENT_PATH from '../../resources/markdown.md?asset';

const promiseFs = fs.promises;

// 默认工作区：改名前的 ~/Documents/Slothdown 或 ~/Documents/codes/LazyBox 存在就继续用（老用户的文章都在里面），新安装用 ~/Documents/Capydown
export const defaultAppDir = pickDefaultAppDir(app.getPath('documents'), fs.existsSync);
export const defaultDocumentName = '探索 Markdown';
export const defaultDocumentPath = path.join(defaultAppDir, `${defaultDocumentName}.md`);

export const checkIfDirExist = async (dirname: string) => {
  try {
    const stats = await promiseFs.stat(dirname);
    return stats.isDirectory();
  } catch(err) {
    console.log('checkIfDirExist fs stats error', err);
    return false;
  }
}

export const checkIfFileExist = async (filename: string) => {
  try {
    const stats = await promiseFs.stat(filename);
    return stats.isFile();
  } catch(err) {
    console.log('checkIfFileExist fs stats error', err);
    return false;
  }
}

export const createDir = async (dirname: string) => {
  const isDirExist = await checkIfDirExist(dirname);
  if (isDirExist) {
    console.log('Directory already exists:', dirname);
    return dirname; // 目录已存在，返回路径表示成功
  }
  try {
    await promiseFs.mkdir(dirname, { recursive: true });
    console.log('Directory created successfully:', dirname);
    return dirname;
  } catch(e) {
    console.log('mkdir error', e);
    return false;
  }
}

export const writeContent2File = async (dirname: string, filename: string, content: string) => {
  try {
    const filePath = path.join(dirname, filename);
    const ifFileExist = await checkIfFileExist(filePath);
    if (!ifFileExist) {
      await promiseFs.writeFile(filePath, content, { encoding: 'utf-8' });
      return filePath;
    }
    return '';
  } catch(e) {
    console.log('writeFile error', dirname, filename, e);
    return '';
  }
}

export const updateContent2File = async (dirname: string, filename: string, content: string, expected?: string | null) => {
  const filePath = path.join(dirname, filename)
  if (expected !== undefined) return saveDocument(filePath, content, expected)
  // Legacy post API returns a path or an empty string.
  try {
    await promiseFs.writeFile(filePath, content, { encoding: 'utf-8' });
    return filePath;
  } catch(e) {
    console.log('writeFile error', dirname, filename, e);
    return '';
  }
}

export const renameFile = (dirname: string, originFilename: string, newFileName: string) =>
  renameNode(path.join(dirname, originFilename), path.join(dirname, newFileName))

export const removeFile = async (dirname: string, filename: string) => {
  try {
    const filePath = path.join(dirname, filename);
    await promiseFs.unlink(filePath)
    return filePath
  } catch(e) {
    console.log('writeFile error', dirname, filename, e);
    return '';
  }
}

export const getFileContent = async (dirname: string, filename: string) => {
  try {
    const filePath = path.join(dirname, filename);
    return await promiseFs.readFile(filePath, { encoding: 'utf-8' });
  } catch(e) {
    console.log('writeFile error', dirname, filename, e);
    return '';
  }
}

export const initDocumentDir = async () => {
  await createDir(defaultAppDir);

  // 如果第一次启动应用，则创建默认文件（存储键沿用改名前的 lazybox- 前缀，老用户不会再收到一份示例文档）
  if (!getStore('lazybox-first-run-4')) {
    const defaultFileContent = await promiseFs.readFile(DEFAULT_DOCUMENT_PATH, { encoding: 'utf-8' });
    writeContent2File(defaultAppDir, `${defaultDocumentName}.md`, defaultFileContent);
    setStore('lazybox-first-run-4', '1');
  }
}

// 文件夹操作
export const createFolder = async (dirPath: string, folderName: string) => {
  try {
    const folderPath = path.join(dirPath, folderName);
    const isFolderExist = await checkIfDirExist(folderPath);
    if (isFolderExist) {
      return '';
    }
    await promiseFs.mkdir(folderPath, { recursive: true });
    return folderPath;
  } catch(e) {
    console.log('createFolder error', dirPath, folderName, e);
    return '';
  }
}

const renameNode = async (oldPath: string, newPath: string) => {
  const result = await transferNode('move', oldPath, newPath)
  return result.ok ? result.path : ''
}

export const renameFolder = renameNode

export const removeFolder = async (folderPath: string) => {
  try {
    await promiseFs.rm(folderPath, { recursive: true, force: true });
    return folderPath;
  } catch(e) {
    console.log('removeFolder error', folderPath, e);
    return '';
  }
}

export const moveFileOrFolder = (source: string, target: string, strategy?: ConflictStrategy) =>
  transferNode('move', source, target, strategy)

export const copyFile = (source: string, target: string, strategy?: ConflictStrategy) =>
  transferNode('copy', source, target, strategy)

// 读取目录树（递归）
export interface FileNodeData {
  id: string
  name: string
  type: 'file' | 'folder'
  path: string
  parentId?: string
  children?: FileNodeData[]
  metadata?: {
    createdAt: Date
    updatedAt: Date
    size?: number
  }
}

// 侧栏按需取一层，通过 Dirent 区分文件和目录，避免为每个条目额外 stat。
const byName = new Intl.Collator('zh-CN')
export const readDirectoryLevel = async (dirPath: string): Promise<FileNodeData[]> => {
  const entries = await promiseFs.readdir(dirPath, { withFileTypes: true })
  return entries.filter(entry => !entry.name.startsWith('.')).map((entry): FileNodeData => {
    const fullPath = path.join(dirPath, entry.name)
    return { id: fullPath, path: fullPath, name: entry.name, type: entry.isDirectory() ? 'folder' : 'file' }
  }).sort((a, b) => a.type === b.type ? byName.compare(a.name, b.name) : a.type === 'folder' ? -1 : 1)
}

export const readDirectoryTree = async (dirPath: string, parentId?: string): Promise<FileNodeData[]> => {
  try {
    const entries = await promiseFs.readdir(dirPath, { withFileTypes: true });
    const nodes: FileNodeData[] = [];

    for (const entry of entries) {
      // 跳过隐藏文件（以.开头的文件）
      if (entry.name.startsWith('.')) {
        continue;
      }
      
      const fullPath = path.join(dirPath, entry.name);
      const stats = await promiseFs.stat(fullPath);
      
      const nodeId = fullPath.replace(defaultAppDir, '').replace(/^\//, '');
      
      const node: FileNodeData = {
        id: nodeId || 'root',
        name: entry.name,
        type: entry.isDirectory() ? 'folder' : 'file',
        path: fullPath,
        parentId,
        metadata: {
          createdAt: stats.birthtime,
          updatedAt: stats.mtime,
          size: stats.size,
        }
      };

      if (entry.isDirectory()) {
        node.children = await readDirectoryTree(fullPath, nodeId);
      }

      nodes.push(node);
    }

    // 按类型（文件夹在前）和名称排序
    return nodes.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'folder' ? -1 : 1;
      }
      return a.name.localeCompare(b.name, 'zh-CN');
    });
  } catch(e) {
    console.log('readDirectoryTree error', dirPath, e);
    return [];
  }
}