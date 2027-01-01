<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { fileStem } from '../../../../shared/file-types'
import { MarkdownEditor } from '@renderer/editor'
import { loadLocalImage } from '@renderer/utils/local-image'
import { renderMermaid, type MermaidTheme } from '@renderer/utils/mermaid'

const props = defineProps<{ path: string, text: string, theme: MermaidTheme }>()
defineEmits<{ close: [] }>()
const host = ref<HTMLElement>()
let reader: MarkdownEditor | undefined
onMounted(() => {
  const base = props.path.replace(/[\\/][^\\/]+$/, '')
  reader = new MarkdownEditor({ parent: host.value!, preview: {
    renderMermaid, mermaidTheme: props.theme, resolveImage: src => loadLocalImage(src, base),
  } })
  reader.loadDocument(props.text, true)
})
watch(() => props.theme, theme => reader?.setMermaidTheme(theme))
onBeforeUnmount(() => reader?.destroy())
</script>

<template>
  <aside aria-label="对照阅读">
    <header>
      <span :title="path">{{ fileStem(path) }}</span>
      <small>只读快照</small>
      <button title="关闭对照" @click="$emit('close')"><X :size="15" /></button>
    </header>
    <div ref="host" class="lb-editor" />
  </aside>
</template>

<style scoped>
aside { width: 48%; min-width: 0; flex-shrink: 0; border-left: 1px solid var(--lb-border); }
header { display: flex; height: 32px; gap: 10px; align-items: center; padding: 0 14px; font-size: 13px; color: var(--lb-muted); }
span { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
button { padding: 5px; }
.lb-editor { height: calc(100% - 32px); }
</style>
