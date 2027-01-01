<script setup lang="ts">
import { fileStem } from '../../../../shared/file-types'
import { useWorkspaceStore } from '@renderer/stores'
import { useFileTreeStore } from '@renderer/stores/fileTree'
import type { FileNode } from '@renderer/types'
import FileTree from '@renderer/components/FileTree/FileTree.vue'
import emitter from '@renderer/utils/event'
import { copyFilePath, openFolderLabel, revealLocation } from '@renderer/utils/file-location'
import { MoreHorizontal, X, RefreshCw, Plus, FolderPlus, Copy, FolderOpen } from 'lucide-vue-next'
import { toast } from '@renderer/utils/toast'
import { useDocument } from '@renderer/composables/useDocument'

const fileTreeStore = useFileTreeStore()
const workspaceStore = useWorkspaceStore()
const doc = useDocument()

// 对话框状态
const createFileDialog = ref(false)
const createFolderDialog = ref(false)
const renameDialog = ref(false)
const deleteDialog = ref(false)

// 输入框内容
const newFileName = ref('')
const newFolderName = ref('')
const renameValue = ref('')

// 当前操作的节点
const currentNode = ref<FileNode | null>(null)
const parentFolderForCreate = ref<FileNode | null>(null)

// 关闭工作区
const handleCloseWorkspace = () => doc.changeWorkspace(null)

const handleWorkspaceChange = (workspaceId: string) => {
  if (workspaceId)
    void doc.changeWorkspace(workspaceId)
}

const handleRefreshFileTree = async () => {
  if (await fileTreeStore.loadFileTree())
    toast.success('文件树已刷新')
}

// 加载文件树
onMounted(async () => {
  // 监听新建文件事件
  emitter.on('new-file', () => {
    handleCreateFile()
  })
})

onUnmounted(() => {
  emitter.off('new-file')
})

// 选择文件：交给 useDocument 打开（会先保存当前文件）
const handleSelectNode = async (node: FileNode) => {
  if (node.type === 'folder')
    fileTreeStore.selectNode(node)
  else
    await doc.openNode(node)
}

// 创建文件
const handleCreateFile = (parentNode: FileNode | null = null) => {
  createFileDialog.value = true
  newFileName.value = ''
  
  // 优先使用传入的父节点，其次使用当前选中的节点（如果是文件夹）
  if (parentNode) {
    parentFolderForCreate.value = parentNode
  } else if (fileTreeStore.selectedNode?.type === 'folder') {
    parentFolderForCreate.value = fileTreeStore.selectedNode
  } else {
    parentFolderForCreate.value = null
  }
}

const confirmCreateFile = async () => {
  if (!newFileName.value.trim()) {
    toast.error('文件名不能为空')
    return
  }

  // 确定父目录路径
  const parentPath = parentFolderForCreate.value?.path || getDefaultAppDir()
  
  const result = await fileTreeStore.createFile(parentPath, newFileName.value)
  if (result) {
    createFileDialog.value = false
    
    // 选中新创建的文件
    const newNode = await fileTreeStore.findPath(result)
    if (newNode) {
      await handleSelectNode(newNode)
    }
  }
}

// 创建文件夹
const handleCreateFolder = (parentNode: FileNode | null) => {
  createFolderDialog.value = true
  newFolderName.value = ''
  parentFolderForCreate.value = parentNode
}

const confirmCreateFolder = async () => {
  if (!newFolderName.value.trim()) {
    toast.error('文件夹名不能为空')
    return
  }

  const parentPath = parentFolderForCreate.value?.path || getDefaultAppDir()
  
  const result = await fileTreeStore.createFolder(parentPath, newFolderName.value)
  if (result) {
    createFolderDialog.value = false
  }
}

// 重命名
const handleRename = (node: FileNode) => {
  currentNode.value = node
  renameValue.value = node.type === 'file'
    ? fileStem(node.name)
    : node.name
  renameDialog.value = true
}

const confirmRename = async () => {
  if (!renameValue.value.trim()) {
    toast.error('名称不能为空')
    return
  }

  if (currentNode.value) {
    const original = currentNode.value
    const oldPath = original.path
    if (renameValue.value.trim() === (original.type === 'file' ? fileStem(original.name) : original.name)) {
      renameDialog.value = false
      return
    }
    if (!await doc.flushSave()) return
    const result = await fileTreeStore.renameNode(original, renameValue.value.trim())
    if (result) {
      renameDialog.value = false
      doc.pathChanged(oldPath, result)
    }
  }
}

// 删除
const handleDelete = (node: FileNode) => {
  currentNode.value = node
  deleteDialog.value = true
}

const trashName = /Mac/i.test(navigator.userAgent) ? '废纸篓' : '回收站'
const deleting = ref(false)
const confirmDelete = async () => {
  if (!currentNode.value || deleting.value) return
  deleting.value = true
  try {
    if (await doc.trashNode(currentNode.value)) deleteDialog.value = false
  }
  finally {
    deleting.value = false
  }
}

// 移动节点
const handleMoveNode = async (sourceNode: FileNode, targetNode: FileNode) => {
  if (!await doc.flushSave()) return
  const result = await fileTreeStore.moveNode(sourceNode, targetNode)
  if (result)
    await doc.documentMoved(sourceNode.path, result)
}

// 复制节点
const handleCopyNode = async (sourceNode: FileNode, targetNode: FileNode) => {
  if (!await doc.flushSave()) return
  await fileTreeStore.copyNode(sourceNode, targetNode)
}

// 获取默认应用目录
const getDefaultAppDir = () => {
  return fileTreeStore.getWorkspacePath()
}
</script>

<template>
  <div class="file-tree-panel">
    <div class="panel-content">
      <!-- 工作区标题栏 -->
      <div class="workspace-header">
        <Select 
          :model-value="workspaceStore.currentWorkspaceId || undefined"
          @update:model-value="handleWorkspaceChange"
        >
          <SelectTrigger class="workspace-select" aria-label="切换工作区" :title="fileTreeStore.currentWorkspacePath">
            <SelectValue :placeholder="workspaceStore.currentWorkspace?.name || '选择工作区'" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem 
              v-for="workspace in workspaceStore.workspaces" 
              :key="workspace.id"
              :value="workspace.id"
            >
              <div class="workspace-item">
                <span v-if="workspace.icon" class="workspace-icon">{{ workspace.icon }}</span>
                <span class="workspace-item-name">{{ workspace.name }}</span>
              </div>
            </SelectItem>
          </SelectContent>
        </Select>
        <div class="workspace-actions">
          <TooltipProvider :delay-duration="200">
            <Tooltip>
              <TooltipTrigger as-child>
                <Button size="xs" variant="ghost" aria-label="新建文件" @click="handleCreateFile(null)">
                  <Plus class="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">新建文件</TooltipContent>
            </Tooltip>
          </TooltipProvider>

          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button size="xs" variant="ghost" aria-label="工作区操作" title="工作区操作">
                <MoreHorizontal class="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem @select="handleCreateFolder(null)">
                <FolderPlus class="mr-2 size-4" />
                新建文件夹
              </DropdownMenuItem>
              <DropdownMenuItem :disabled="fileTreeStore.isLoading" @select="handleRefreshFileTree">
                <RefreshCw class="mr-2 size-4" />
                刷新
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem @select="revealLocation(fileTreeStore.currentWorkspacePath, true)">
                <FolderOpen class="mr-2 size-4" />
                {{ openFolderLabel }}工作区
              </DropdownMenuItem>
              <DropdownMenuItem @select="copyFilePath(fileTreeStore.currentWorkspacePath)">
                <Copy class="mr-2 size-4" />
                复制工作区路径
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem @click="handleCloseWorkspace">
                <X class="mr-2 size-4" />
                关闭工作区
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      
      <!-- 文件树 -->
      <FileTree
        :key="workspaceStore.currentWorkspaceId ?? undefined"
        :nodes="fileTreeStore.fileTree"
        :selected-id="fileTreeStore.selectedNode?.id"
        @select="handleSelectNode"
        @create-file="handleCreateFile"
        @create-folder="handleCreateFolder"
        @rename-node="handleRename"
        @delete-node="handleDelete"
        @move-node="handleMoveNode"
        @copy-node="handleCopyNode"
      />
    </div>

    <!-- 创建文件对话框 -->
    <Dialog v-model:open="createFileDialog">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>新建文件</DialogTitle>
          <DialogDescription>
            请输入文件名（自动添加 .md 后缀）
          </DialogDescription>
        </DialogHeader>
        <Input v-model="newFileName" placeholder="文件名" @keydown.enter="!$event.isComposing && $event.keyCode !== 229 && confirmCreateFile()" />
        <DialogFooter>
          <Button variant="outline" @click="createFileDialog = false">
            取消
          </Button>
          <Button @click="confirmCreateFile">
            确定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 创建文件夹对话框 -->
    <Dialog v-model:open="createFolderDialog">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>新建文件夹</DialogTitle>
          <DialogDescription>
            请输入文件夹名称
          </DialogDescription>
        </DialogHeader>
        <Input v-model="newFolderName" placeholder="文件夹名称" @keydown.enter="!$event.isComposing && $event.keyCode !== 229 && confirmCreateFolder()" />
        <DialogFooter>
          <Button variant="outline" @click="createFolderDialog = false">
            取消
          </Button>
          <Button @click="confirmCreateFolder">
            确定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 重命名对话框 -->
    <Dialog v-model:open="renameDialog">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>重命名</DialogTitle>
          <DialogDescription>
            请输入新的名称
          </DialogDescription>
        </DialogHeader>
        <Input v-model="renameValue" @keydown.enter="!$event.isComposing && $event.keyCode !== 229 && confirmRename()" />
        <DialogFooter>
          <Button variant="outline" @click="renameDialog = false">
            取消
          </Button>
          <Button @click="confirmRename">
            确定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <!-- 删除确认对话框 -->
    <AlertDialog v-model:open="deleteDialog">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>移至{{ trashName }}</AlertDialogTitle>
          <AlertDialogDescription>
            确定要将“{{ currentNode?.name }}”移至系统{{ trashName }}吗？
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel :disabled="deleting">取消</AlertDialogCancel>
          <AlertDialogAction :disabled="deleting" @click.prevent="confirmDelete">
            移至{{ trashName }}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>

<style scoped>
.file-tree-panel {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.panel-content {
  height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

/* 工作区标题栏 */
.workspace-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 10px;
  flex-shrink: 0;
  gap: 4px;
}

.workspace-select {
  flex: 1;
  height: 28px;
  min-width: 0;
  background-color: transparent;
  border: none;
  box-shadow: none;
  color: var(--lb-fg-strong);
  font-size: 13px;
  font-weight: 600;
  padding: 0 6px;
  border-radius: 6px;
}

.workspace-select:hover {
  background-color: var(--lb-hover);
}

.workspace-select :deep(svg) {
  color: var(--lb-muted);
  opacity: 1;
  margin-left: 6px;
  width: 14px;
}

.workspace-item {
  display: flex;
  align-items: center;
  gap: 8px;
}

.workspace-icon {
  font-size: 1rem;
  line-height: 1;
}

.workspace-item-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.workspace-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.workspace-actions :deep(button) {
  color: var(--lb-muted);
  height: 28px;
  width: 28px;
  border-radius: 6px;
  padding: 0;
}

.workspace-actions :deep(button:hover),
.workspace-actions :deep(button[data-state='open']) {
  background: var(--lb-hover);
  color: var(--lb-fg);
}
</style>
