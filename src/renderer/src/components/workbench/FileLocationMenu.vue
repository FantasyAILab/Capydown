<script setup lang="ts">
import { Copy, FolderOpen, FolderSearch, LocateFixed, TextSelect } from 'lucide-vue-next'
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from '@renderer/components/ui/context-menu'
import { useFileTreeStore } from '@renderer/stores/fileTree'
import { copyFilePath, openFolderLabel, revealLabel, revealLocation } from '@renderer/utils/file-location'
import { workspaceRelativePath } from '../../../../shared/file-location'

const props = defineProps<{ path: string, folder?: boolean, locate?: boolean }>()
const emit = defineEmits<{ locate: [path: string], opened: [open: boolean] }>()
const tree = useFileTreeStore()
const relative = computed(() => workspaceRelativePath(props.path, tree.currentWorkspacePath))

function keyboardMenu(event: KeyboardEvent) {
  if (event.key !== 'F10' || !event.shiftKey || !(event.target instanceof HTMLElement)) return
  event.preventDefault()
  const rect = event.target.getBoundingClientRect()
  event.target.dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, button: 2, clientX: rect.left + 12, clientY: rect.bottom,
  }))
}
</script>

<template>
  <ContextMenu @update:open="emit('opened', $event)">
    <ContextMenuTrigger as-child :disabled="!path" @keydown="keyboardMenu">
      <slot />
    </ContextMenuTrigger>
    <ContextMenuContent class="lb-location-menu" :collision-padding="8" aria-label="文件操作">
      <div class="lb-path" :title="path" dir="auto">{{ path }}</div>
      <ContextMenuSeparator />
      <ContextMenuItem v-if="locate && relative" @select="emit('locate', path)">
        <LocateFixed />在文件树中定位
      </ContextMenuItem>
      <ContextMenuItem @select="revealLocation(path)">
        <FolderSearch />{{ revealLabel }}
      </ContextMenuItem>
      <ContextMenuItem v-if="folder" @select="revealLocation(path, true)">
        <FolderOpen />{{ openFolderLabel }}
      </ContextMenuItem>
      <ContextMenuItem @select="copyFilePath(path)">
        <Copy />复制完整路径
      </ContextMenuItem>
      <ContextMenuItem v-if="relative" :title="relative" @select="copyFilePath(path, tree.currentWorkspacePath)">
        <TextSelect />复制相对路径
      </ContextMenuItem>
      <slot name="actions" />
    </ContextMenuContent>
  </ContextMenu>
</template>

<style>
.lb-location-menu[role="menu"] {
  width: min(300px, calc(100vw - 16px));
  max-height: min(calc(100vh - 16px), var(--radix-context-menu-content-available-height, 100vh));
  overflow-y: auto;
  background: var(--lb-popover-bg);
  color: var(--lb-fg);
  border: 1px solid var(--lb-border);
  border-radius: 10px;
  box-shadow: var(--lb-shadow);
  padding: 5px;
  font-family: var(--lb-ui-font);
  -webkit-app-region: no-drag;
}
.lb-location-menu .lb-path {
  font-size: 12px;
  line-height: 1.5;
  padding: 6px 9px;
  overflow-wrap: anywhere;
  color: var(--lb-muted);
  user-select: text;
}
.lb-location-menu [role="menuitem"] {
  font-size: 13px;
  line-height: 20px;
  gap: 10px;
  border-radius: 5px;
  color: var(--lb-fg);
}
.lb-location-menu [role="menuitem"][data-highlighted] { background: var(--lb-active); color: var(--lb-fg-strong); }
.lb-location-menu [role="menuitem"] svg { width: 15px; height: 15px; color: var(--lb-muted); }
.lb-location-menu [role="separator"] { background: var(--lb-border); margin: 4px; }
.lb-location-menu .danger:is([role="menuitem"],[role="menuitem"][data-highlighted]), .lb-location-menu .danger svg { color: var(--lb-danger, #c7443a); }
</style>
