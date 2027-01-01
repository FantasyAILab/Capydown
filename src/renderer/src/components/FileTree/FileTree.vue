<script setup lang="ts">
import type { FileNode } from '@renderer/types'
import FileTreeNode from './FileTreeNode.vue'
import { useFileTreeStore } from '@renderer/stores/fileTree'
import emitter from '@renderer/utils/event'
import FileLocationMenu from '../workbench/FileLocationMenu.vue'
import { ContextMenuItem, ContextMenuSeparator } from '@renderer/components/ui/context-menu'
import { toast } from '@renderer/utils/toast'
import { Search, X, FolderPlus, FilePlus, Pencil, Trash2, FileText } from 'lucide-vue-next'

interface Props {
  nodes: FileNode[]
  selectedId?: string | null
}

const props = withDefaults(defineProps<Props>(), {
  selectedId: null,
})

const emit = defineEmits<{
  select: [node: FileNode]
  createFile: [parentNode: FileNode | null]
  createFolder: [parentNode: FileNode | null]
  renameNode: [node: FileNode]
  deleteNode: [node: FileNode]
  moveNode: [sourceNode: FileNode, targetNode: FileNode]
  copyNode: [sourceNode: FileNode, targetNode: FileNode]
}>()

// 搜索功能
const tree = useFileTreeStore()
const searchQuery = ref('')
const isSearching = computed(() => searchQuery.value.trim() !== '')
watch([isSearching, () => tree.isLoading], ([searching, loading]) => {
  if (searching && !loading) void tree.indexWorkspace()
})

// 展开状态管理
const expandedIds = ref<Set<string>>(new Set())

// 选中的文件（例如从快速打开进入）所在的文件夹自动展开
function expandAncestors(nodes: FileNode[], targetId: string, trail: string[] = []): boolean {
  for (const n of nodes) {
    if (n.id === targetId) {
      trail.forEach(id => expandedIds.value.add(id))
      return true
    }
    if (n.children && expandAncestors(n.children, targetId, [...trail, n.id]))
      return true
  }
  return false
}

watch(() => [props.selectedId, props.nodes] as const, ([id]) => {
  if (id)
    expandAncestors(props.nodes, id)
}, { immediate: true })

function revealFolder(id: unknown) {
  if (typeof id === 'string' && expandAncestors(props.nodes, id))
    expandedIds.value.add(id)
}
onMounted(() => emitter.on('reveal-folder', revealFolder))
onUnmounted(() => emitter.off('reveal-folder', revealFolder))

// 拖拽状态
const draggingId = ref<string | null>(null)
const dragOverId = ref<string | null>(null)

// 右键菜单
const container = ref<HTMLElement>()
const contextMenuNode = ref<FileNode | null>(null)

// 切换折叠状态
const toggleNode = (node: FileNode) => {
  const nodeId = node.id
  if (expandedIds.value.has(nodeId)) {
    expandedIds.value.delete(nodeId)
  } else {
    expandedIds.value.add(nodeId)
    const folder = isSearching.value ? tree.findNodeByPath(props.nodes, node.path) : node
    if (folder) void tree.loadChildren(folder)
  }
}

// 选择节点
const handleSelect = (node: FileNode) => {
  // 与 Typora 一致：单击文件夹整行即可展开 / 折叠
  if (node.type === 'folder')
    toggleNode(node)
  emit('select', node)
}

// Right-clicking a sibling must not open it or use the active file as the target.
const handleContextMenu = (_event: MouseEvent, node: FileNode) => {
  contextMenuNode.value = node
}

function creationFolder() {
  const node = contextMenuNode.value
  if (node?.type === 'folder') return node
  const parent = node?.path.slice(0, Math.max(node.path.lastIndexOf('/'), node.path.lastIndexOf('\\')))
  if (parent) {
    const folder = tree.findNodeByPath(props.nodes, parent)
    if (folder) return folder
  }
  // An explicit root prevents falling back to another selected folder.
  const root = tree.currentWorkspacePath
  return { type: 'folder', path: root, id: root, name: root } satisfies FileNode
}

async function revealPath(path: unknown) {
  if (typeof path !== 'string') return
  try {
    const node = await tree.findPath(path)
    if (!node || !expandAncestors(props.nodes, node.id)) {
      toast.info('未在当前文件树中找到该文件，请刷新后重试')
      return
    }
    clearSearch()
    tree.selectNode(node)
    await nextTick()
    const row = container.value?.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"] .node-name`)
    row?.focus({ preventScroll: true })
    row?.scrollIntoView({ block: 'nearest' })
  }
  catch { toast.error('无法读取文件所在目录') }
}
onMounted(() => emitter.on('reveal-file', revealPath))
onUnmounted(() => emitter.off('reveal-file', revealPath))

function navigate(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const target = event.target
  if (!(target instanceof HTMLElement) || !target.matches('.node-name') || !container.value) return
  if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  const names = Array.from(container.value.querySelectorAll<HTMLButtonElement>('.node-name'))
  const index = names.indexOf(target as HTMLButtonElement)
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    const right = event.key === 'ArrowRight'
    const expanded = target.getAttribute('aria-expanded')
    if (expanded === (right ? 'false' : 'true')) {
      target.closest('.file-tree-node')?.querySelector<HTMLButtonElement>('.toggle-btn')?.click()
    }
    else if (right && expanded === 'true') {
      target.closest('.file-tree-node')?.nextElementSibling?.querySelector<HTMLButtonElement>('.node-name')?.focus()
    }
    else if (!right) {
      target.closest('.file-tree-node')?.parentElement?.parentElement?.querySelector<HTMLButtonElement>(':scope > .file-tree-node .node-name')?.focus()
    }
    return
  }
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? names.length - 1 : index + (event.key === 'ArrowDown' ? 1 : -1)
  names[next]?.focus()
}

// 拖拽处理
const handleDragStart = (_event: DragEvent, node: FileNode) => {
  draggingId.value = node.id
}

const handleDragOver = (_event: DragEvent, node: FileNode) => {
  dragOverId.value = node.id
}

const handleDrop = async (event: DragEvent, targetNode: FileNode) => {
  const sourceId = event.dataTransfer!.getData('nodeId')
  
  if (!sourceId || sourceId === targetNode.id) {
    draggingId.value = null
    dragOverId.value = null
    return
  }

  // 找到源节点
  const sourceNode = findNodeById(props.nodes, sourceId)
  if (!sourceNode) return

  // 判断是移动还是复制
  if (event.ctrlKey || event.metaKey) {
    emit('copyNode', sourceNode, targetNode)
  } else {
    emit('moveNode', sourceNode, targetNode)
  }

  draggingId.value = null
  dragOverId.value = null
}

// 递归查找节点
const findNodeById = (nodes: FileNode[], id: string): FileNode | null => {
  for (const node of nodes) {
    if (node.id === id) return node
    if (node.children) {
      const found = findNodeById(node.children, id)
      if (found) return found
    }
  }
  return null
}

// 搜索过滤
const filteredNodes = computed(() => {
  if (!isSearching.value) return props.nodes
  return filterNodes(props.nodes, searchQuery.value.toLowerCase())
})

const filterNodes = (nodes: FileNode[], query: string): FileNode[] => {
  const result: FileNode[] = []
  
  for (const node of nodes) {
    const nameMatch = node.name.toLowerCase().includes(query)
    let filteredChildren: FileNode[] = []
    
    if (node.children) {
      filteredChildren = filterNodes(node.children, query)
    }
    
    if (nameMatch || filteredChildren.length > 0) {
      result.push({
        ...node,
        children: filteredChildren.length > 0 ? filteredChildren : node.children,
      })
      
      // 自动展开匹配的节点
      if (node.type === 'folder' && (nameMatch || filteredChildren.length > 0)) {
        expandedIds.value.add(node.id)
      }
    }
  }
  
  return result
}

const clearSearch = () => {
  searchQuery.value = ''
}

// 暴露给父组件的方法
defineExpose({
  expandNode: (nodeId: string) => expandedIds.value.add(nodeId),
  collapseNode: (nodeId: string) => expandedIds.value.delete(nodeId),
  expandAll: () => {
    const expandAll = (nodes: FileNode[]) => {
      nodes.forEach(node => {
        if (node.type === 'folder') {
          expandedIds.value.add(node.id)
          if (node.children) expandAll(node.children)
        }
      })
    }
    expandAll(props.nodes)
  },
  collapseAll: () => expandedIds.value.clear(),
})
</script>

<template>
  <div class="file-tree">
    <!-- 搜索栏 -->
    <div class="search-bar">
      <div class="search-input-wrapper">
        <Search class="search-icon size-3.5" aria-hidden="true" />
        <input
          v-model="searchQuery"
          type="text"
          aria-label="搜索文件名"
          placeholder="搜索文件名"
          class="search-input"
        >
        <button
          v-if="isSearching"
          class="clear-btn"
          aria-label="清除搜索"
          @click="clearSearch"
        >
          <X class="size-4" />
        </button>
      </div>
    </div>

    <!-- 文件树 -->
    <FileLocationMenu
      :path="contextMenuNode?.path || tree.currentWorkspacePath"
      :folder="contextMenuNode?.type !== 'file'"
      @opened="!$event && (contextMenuNode = null)"
    >
      <div ref="container" class="tree-container" @keydown="navigate" @contextmenu.capture="contextMenuNode = null">
        <FileTreeNode
          v-for="node in filteredNodes"
          :key="node.id"
          :node="node"
          :is-expanded="expandedIds.has(node.id)"
          :is-selected="selectedId === node.id"
          :is-dragging="draggingId === node.id"
          :expanded-ids="expandedIds"
          :selected-id="selectedId"
          :dragging-id="draggingId"
          @toggle="toggleNode"
          @select="handleSelect"
          @context-menu="handleContextMenu"
          @drag-start="handleDragStart"
          @drag-over="handleDragOver"
          @drop="handleDrop"
        />

        <div v-if="tree.error || !filteredNodes.length || (isSearching && tree.indexing)" class="empty-state" role="status">
          <p v-if="tree.error">{{ tree.error }}</p>
          <p v-else-if="tree.isLoading">正在读取文件夹…</p>
          <p v-else-if="isSearching && tree.indexing">正在搜索子文件夹…</p>
          <p v-else-if="isSearching">没有找到匹配的文件</p>
          <p v-else>暂无文件</p>
        </div>
      </div>
      <template #actions>
        <ContextMenuSeparator />
        <ContextMenuItem v-if="contextMenuNode?.type === 'file'" @select="handleSelect(contextMenuNode)">
          <FileText />打开文件
        </ContextMenuItem>
        <ContextMenuItem @select="emit('createFile', creationFolder())">
          <FilePlus />新建文件
        </ContextMenuItem>
        <ContextMenuItem @select="emit('createFolder', creationFolder())">
          <FolderPlus />新建文件夹
        </ContextMenuItem>
        <template v-if="contextMenuNode">
          <ContextMenuSeparator />
          <ContextMenuItem @select="emit('renameNode', contextMenuNode)">
            <Pencil />重命名
          </ContextMenuItem>
          <ContextMenuItem class="danger" @select="emit('deleteNode', contextMenuNode)">
            <Trash2 />删除
          </ContextMenuItem>
        </template>
      </template>
    </FileLocationMenu>
  </div>
</template>

<style scoped>
.file-tree {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  background-color: transparent;
}

.search-bar {
  padding: 4px 12px 8px;
  flex-shrink: 0;
}

.search-input-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 9px;
  color: var(--lb-muted);
  pointer-events: none;
}

.search-input {
  width: 100%;
  height: 30px;
  padding: 0 30px;
  font-size: 12px;
  border: 1px solid transparent;
  border-radius: 7px;
  outline: none;
  transition: border-color 0.15s ease, background-color 0.15s ease;
  background-color: var(--lb-hover);
  color: var(--lb-fg);
}

.search-input:focus {
  border-color: var(--lb-border-strong);
  background-color: var(--lb-bg);
}

.search-input::placeholder {
  color: var(--lb-muted);
}

.clear-btn {
  position: absolute;
  right: 3px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px;
  background: none;
  border: none;
  cursor: pointer;
  color: var(--lb-muted);
  border-radius: 4px;
}

.clear-btn:hover {
  background-color: var(--lb-hover);
  color: var(--lb-fg);
}

.tree-container {
  flex: 1;
  overflow-y: auto;
  padding: 2px 0 24px;
}

.empty-state {
  padding: 24px;
  text-align: center;
  color: var(--lb-muted);
  font-size: 13px;
}
</style>
