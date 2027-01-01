<script setup lang="ts">
import { fileTypeOf, stripMarkdownExtension } from '../../../../shared/file-types'
import type { FileNode } from '@renderer/types'
import { ChevronRight, ChevronDown, Folder, FolderOpen, FileText, Image, File, FileType } from 'lucide-vue-next'

interface Props {
  node: FileNode
  level?: number
  isExpanded?: boolean
  isSelected?: boolean
  isDragging?: boolean
  // 递归传给子节点的树状态（以前靠 $attrs 传，但 $attrs 的键是 kebab-case，深层节点拿不到）
  expandedIds?: Set<string>
  selectedId?: string | null
  draggingId?: string | null
}

const props = withDefaults(defineProps<Props>(), {
  level: 0,
  isExpanded: false,
  isSelected: false,
  isDragging: false,
  expandedIds: () => new Set<string>(),
  selectedId: null,
  draggingId: null,
})

const emit = defineEmits<{
  toggle: [node: FileNode]
  select: [node: FileNode]
  contextMenu: [event: MouseEvent, node: FileNode]
  dragStart: [event: DragEvent, node: FileNode]
  dragOver: [event: DragEvent, node: FileNode]
  drop: [event: DragEvent, node: FileNode]
}>()

const isFolder = computed(() => props.node.type === 'folder')
const childrenCount = computed(() => props.node.children?.length || 0)

const type = computed(() => isFolder.value ? 'folder' : fileTypeOf(props.node.name))
const isImageFile = computed(() => type.value === 'image')
const isMarkdownFile = computed(() => type.value === 'markdown')
const isPdfFile = computed(() => type.value === 'pdf')

const handleToggle = () => {
  if (isFolder.value) {
    emit('toggle', props.node)
  }
}

const handleSelect = () => {
  emit('select', props.node)
}

const handleContextMenu = (event: MouseEvent) => {
  emit('contextMenu', event, props.node)
}

const handleDragStart = (event: DragEvent) => {
  event.dataTransfer!.effectAllowed = 'copyMove'
  event.dataTransfer!.setData('nodeId', props.node.id)
  event.dataTransfer!.setData('nodePath', props.node.path)
  event.dataTransfer!.setData('nodeType', props.node.type)
  emit('dragStart', event, props.node)
}

const handleDragOver = (event: DragEvent) => {
  event.preventDefault()
  if (isFolder.value) {
    event.dataTransfer!.dropEffect = event.ctrlKey || event.metaKey ? 'copy' : 'move'
    emit('dragOver', event, props.node)
  }
}

const handleDrop = (event: DragEvent) => {
  event.preventDefault()
  event.stopPropagation()
  if (isFolder.value) {
    emit('drop', event, props.node)
  }
}

// 窄侧栏里的深层目录仍需给文件名留出空间。
const paddingLeft = computed(() => `min(${props.level * 14 + 4}px, 45%)`)
</script>

<template>
  <div>
    <div
      class="file-tree-node"
      :data-path="node.path"
      :title="node.path"
      :class="{
        'is-selected': isSelected,
        'is-folder': isFolder,
        'is-dragging': isDragging,
      }"
      :style="{ paddingLeft }"
      :draggable="true"
      @click="handleSelect"
      @contextmenu="handleContextMenu"
      @dragstart="handleDragStart"
      @dragover="handleDragOver"
      @drop="handleDrop"
    >
      <div class="node-content">
        <button
          v-if="isFolder"
          class="toggle-btn"
          :aria-expanded="isExpanded"
          :aria-label="(isExpanded ? '折叠' : '展开') + node.name"
          @click.stop="handleToggle"
        >
          <ChevronRight v-if="!isExpanded" class="size-4" />
          <ChevronDown v-else class="size-4" />
        </button>
        <div v-else class="toggle-placeholder" />

        <div class="node-icon" aria-hidden="true">
          <FolderOpen v-if="isFolder && isExpanded" class="size-[15px] node-glyph" />
          <Folder v-else-if="isFolder" class="size-[15px] node-glyph" />
          <Image v-else-if="isImageFile" class="size-[15px] node-glyph" />
          <FileText v-else-if="isMarkdownFile" class="size-[15px] node-glyph" />
          <FileType v-else-if="isPdfFile" class="size-[15px] node-glyph" />
          <File v-else class="size-[15px] node-glyph" />
        </div>

        <button
          class="node-name" :title="node.path" aria-haspopup="menu"
          :aria-current="isSelected ? 'true' : undefined"
          :aria-expanded="isFolder ? isExpanded : undefined"
        >{{ isMarkdownFile ? stripMarkdownExtension(node.name) : node.name }}</button>

        <span v-if="isFolder && childrenCount > 0" class="node-count">
          {{ childrenCount }}
        </span>
      </div>
    </div>

    <template v-if="isFolder && isExpanded && node.children">
      <FileTreeNode
        v-for="child in node.children"
        :key="child.id"
        :node="child"
        :level="level + 1"
        :is-expanded="expandedIds.has(child.id)"
        :is-selected="selectedId === child.id"
        :is-dragging="draggingId === child.id"
        :expanded-ids="expandedIds"
        :selected-id="selectedId"
        :dragging-id="draggingId"
        @toggle="emit('toggle', $event)"
        @select="emit('select', $event)"
        @context-menu="(e: MouseEvent, n: FileNode) => emit('contextMenu', e, n)"
        @drag-start="(e: DragEvent, n: FileNode) => emit('dragStart', e, n)"
        @drag-over="(e: DragEvent, n: FileNode) => emit('dragOver', e, n)"
        @drop="(e: DragEvent, n: FileNode) => emit('drop', e, n)"
      />
    </template>
  </div>
</template>

<style scoped>
.file-tree-node {
  position: relative;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.15s ease;
  border-radius: 6px;
  margin: 1px 8px;
  color: var(--lb-sidebar-fg);
}

.file-tree-node:hover,
.file-tree-node:has(.node-name:focus-visible) {
  background-color: var(--lb-hover);
}

.file-tree-node.is-selected {
  background-color: var(--lb-active);
  color: var(--lb-fg-strong);
  font-weight: 500;
}

.file-tree-node.is-dragging {
  opacity: 0.5;
}

.node-content {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 30px;
  padding-right: 8px;
  font-size: 13px;
}

.toggle-btn {
  display: flex;
  flex-shrink: 0;
  height: 24px;
  align-items: center;
  justify-content: center;
  padding: 0;
  background: none;
  border: none;
  cursor: pointer;
  color: currentColor;
  opacity: 0.85;
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.toggle-btn:hover {
  opacity: 1;
}

.toggle-placeholder {
  width: 16px;
  flex-shrink: 0;
}

.node-glyph {
  color: var(--lb-faint);
  stroke-width: 1.65;
}

.is-folder .node-glyph,
.is-selected .node-glyph {
  color: var(--lb-muted);
}

.node-icon {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  margin-right: 2px;
}

.node-name {
  flex: 1;
  min-width: 0;
  text-align: left;
  height: 24px;
  border-radius: 3px;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: inherit;
}

.node-count {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--lb-muted);
  padding: 0 3px;
  line-height: 18px;
}
</style>

