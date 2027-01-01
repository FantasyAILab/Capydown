<script setup lang="ts">
import FileLocationMenu from './FileLocationMenu.vue'
import { ContextMenuItem, ContextMenuSeparator } from '@renderer/components/ui/context-menu'
import { Columns2, Pin, X } from 'lucide-vue-next'
import { useTabs } from '@renderer/stores/tabs'
import { useDocument } from '@renderer/composables/useDocument'
import { useWorkbenchStore } from '@renderer/stores/workbench'
import { tabLabels } from '../../../../shared/file-location'

defineEmits<{ compare: [path: string], locate: [path: string] }>()
const tabs = useTabs()
const labels = computed(() => tabLabels(tabs.items.map(tab => tab.path)))
const doc = useDocument()
const wb = useWorkbenchStore()
const strip = ref<HTMLElement>()
const dragged = ref('')

async function open(path: string) {
  if (!await doc.openNode(doc.fileNode(path))) return false
  return wb.docPath === path
}

async function close(path: string) {
  if (path === wb.docPath) {
    const index = tabs.items.findIndex(tab => tab.path === path)
    const next = tabs.items[index + 1] ?? tabs.items[index - 1]
    if (!next || !await open(next.path)) return
  }
  if (path !== wb.docPath) tabs.move(path)
}

function reveal() {
  strip.value?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
watch([() => wb.docPath, () => tabs.items], reveal, { flush: 'post' })
onMounted(reveal)
</script>

<template>
  <nav ref="strip" aria-label="打开的文档">
    <FileLocationMenu v-for="tab in tabs.items" :key="tab.path" :path="tab.path" locate @locate="$emit('locate', $event)">
      <div :class="{ active: tab.path === wb.docPath }"
        draggable="true" @dragstart="dragged = tab.path" @dragend="dragged = ''"
        @dragover.prevent @drop.prevent="tabs.reorder(dragged, tab.path)">
        <button class="name" aria-haspopup="menu" :title="tab.path" :aria-current="tab.path === wb.docPath ? 'page' : undefined"
          @click="open(tab.path)" @auxclick.middle="close(tab.path)">{{ labels.get(tab.path) }}</button>
        <button :class="{ pinned: tab.pinned }" :aria-pressed="tab.pinned" :title="tab.pinned ? '取消固定' : '固定标签'" @click="tabs.toggle(tab.path)">
          <Pin :size="12" />
        </button>
        <button title="在右侧对照阅读" @click="$emit('compare', tab.path)"><Columns2 :size="13" /></button>
        <button title="关闭标签" :aria-label="'关闭 ' + labels.get(tab.path)" @click="close(tab.path)"><X :size="13" /></button>
      </div>
      <template #actions>
        <ContextMenuSeparator />
        <ContextMenuItem @select="tabs.toggle(tab.path)"><Pin />{{ tab.pinned ? '取消固定' : '固定标签' }}</ContextMenuItem>
        <ContextMenuItem @select="$emit('compare', tab.path)"><Columns2 />在右侧对照阅读</ContextMenuItem>
        <ContextMenuItem @select="close(tab.path)"><X />关闭标签</ContextMenuItem>
      </template>
    </FileLocationMenu>
  </nav>
</template>

<style scoped>
nav { display: flex; flex-shrink: 0; overflow-x: auto; padding: 2px 12px 5px; gap: 4px; scrollbar-width: thin; }
div { display: flex; align-items: center; color: var(--lb-muted); border-radius: 6px; flex-shrink: 0; }
div:hover { background: var(--lb-hover); }
.active { color: var(--lb-fg); background: var(--lb-active); }
button { padding: 5px; opacity: 0; border-radius: 5px; }
button:hover { background: var(--lb-active); }
.name { padding: 5px 8px; font: 12px/18px var(--lb-ui-font); max-width: 180px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.name, .pinned, div:hover button, div:focus-within button, .active button:last-child { opacity: 1; }
</style>
