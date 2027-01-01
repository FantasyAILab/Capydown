<script setup lang="ts">
/**
 * 极简标题栏（macOS hiddenInset）：居中显示文档名，未保存时带小圆点；
 * 点击文档名可直接重命名。
 */
import { useWorkbenchStore } from '@renderer/stores/workbench'
import { fileStem, isMarkdownFile } from '../../../../shared/file-types'
import { APP_NAME } from '../../../../shared/brand'
import FileLocationMenu from './FileLocationMenu.vue'
import { ContextMenuItem, ContextMenuSeparator } from '@renderer/components/ui/context-menu'
import { History, ImageDown, Smartphone, Pencil } from 'lucide-vue-next'

const props = defineProps<{ renaming: boolean }>()
const emit = defineEmits<{
  'update:renaming': [value: boolean]
  'rename': [name: string]
  'toggleWechat': []
  'exportPng': []
  'history': []
  'locate': [path: string]
}>()

const wb = useWorkbenchStore()
const input = ref<HTMLInputElement>()
const draft = ref('')
const isMac = /Mac/i.test(navigator.userAgent)

watch(() => props.renaming, async (on) => {
  if (on) {
    draft.value = fileStem(wb.docPath)
    await nextTick()
    input.value?.focus()
    input.value?.select()
  }
})

function commit() {
  const name = draft.value.trim()
  emit('update:renaming', false)
  if (name && name !== fileStem(wb.docPath))
    emit('rename', name)
}

function startRename() {
  if (wb.docPath)
    emit('update:renaming', true)
}

</script>

<template>
  <header class="lb-titlebar draggable-area" :class="{ 'is-mac': isMac }">
    <div class="lb-titlebar-center">
      <input
        v-if="renaming"
        ref="input"
        v-model="draft"
        class="lb-rename no-drag"
        aria-label="重命名当前文档"
        spellcheck="false"
        @keydown.enter="!$event.isComposing && $event.keyCode !== 229 && commit()"
        @keydown.esc="!$event.isComposing && emit('update:renaming', false)"
        @blur="commit"
      >
      <template v-else>
        <FileLocationMenu :path="wb.docPath" locate @locate="emit('locate', $event)">
          <button
            class="lb-docname no-drag"
            aria-haspopup="menu"
            :class="{ 'is-empty': !wb.docName }"
            :disabled="!wb.docPath"
            :aria-label="wb.docPath ? '重命名 ' + wb.docName : APP_NAME"
            :title="wb.docPath ? `${wb.docPath}\n点击重命名，右键查看文件位置` : ''"
            @click="startRename"
          >{{ wb.docName || APP_NAME }}</button>
          <template #actions>
            <ContextMenuSeparator />
            <ContextMenuItem @select="startRename"><Pencil />重命名</ContextMenuItem>
          </template>
        </FileLocationMenu>
        <span v-if="wb.dirty" class="lb-dirty" title="有未保存的修改" role="img" aria-label="有未保存的修改" />
      </template>
    </div>
    <div class="lb-titlebar-right no-drag">
      <button v-if="isMarkdownFile(wb.docPath)" class="lb-chip" aria-label="版本历史" title="版本历史" @click="emit('history')">
        <History class="size-3.5" />
      </button>
      <button v-if="isMarkdownFile(wb.docPath)" class="lb-chip" aria-label="导出 PNG 长图" title="导出 PNG 长图" @click="emit('exportPng')">
        <ImageDown class="size-3.5" />
      </button>
      <button
        class="lb-chip"
        :class="{ 'is-active': wb.wechatOpen }"
        aria-label="公众号预览"
        :aria-pressed="wb.wechatOpen"
        :title="`公众号预览（${isMac ? '⌥⌘P' : 'Ctrl+Alt+P'}）`"
        @click="emit('toggleWechat')"
      >
        <Smartphone class="size-3.5" />
        <span>公众号</span>
      </button>
    </div>
  </header>
</template>

<style scoped>
.lb-titlebar {
  position: relative;
  height: 38px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--lb-chrome-bg);
  color: var(--lb-muted);
  user-select: none;
  z-index: 20;
}

.lb-titlebar-center {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: min(64%, max(0px, 100% - 256px));
  min-width: 0;
}

.lb-docname {
  min-width: 0;
  font-size: 13px;
  font-weight: 500;
  color: var(--lb-fg);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 3px 8px;
  border-radius: 6px;
  cursor: default;
  transition: background-color 0.15s;
}

.lb-docname:enabled:hover {
  cursor: text;
  background: var(--lb-hover);
}

.lb-docname.is-empty {
  color: var(--lb-muted);
}

.lb-dirty {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--lb-fg);
  flex-shrink: 0;
}

.lb-rename {
  width: 280px;
  min-width: 0;
  font-size: 13px;
  text-align: center;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid var(--lb-border-strong);
  background: var(--lb-bg);
  color: var(--lb-fg);
  outline: none;
}

.lb-rename:focus {
  border-color: var(--lb-fg-strong);
  box-shadow: 0 0 0 3px var(--lb-focus-ring);
}

.lb-titlebar-right {
  position: absolute;
  right: 12px;
  top: 0;
  height: 100%;
  display: flex;
  align-items: center;
  gap: 4px;
}

.lb-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 7px;
  font-size: 12px;
  color: var(--lb-muted);
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  transition: background-color 0.12s, color 0.12s;
}

.lb-chip svg {
  stroke-width: 1.75;
}

.lb-chip:hover {
  background: var(--lb-hover);
  color: var(--lb-fg);
}

.lb-chip.is-active {
  color: var(--lb-fg-strong);
  background: var(--lb-active);
}
</style>
