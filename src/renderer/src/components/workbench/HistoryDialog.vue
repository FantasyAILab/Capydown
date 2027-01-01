<script setup lang="ts">
import type { RecoveryEntry } from '../../../../shared/document-version'
import type { MarkdownEditor } from '@renderer/editor'
import { compareRevision, restoreRevision } from '@renderer/editor/history'
import { useWorkbenchStore } from '@renderer/stores/workbench'

const props = defineProps<{ path: string, editor: MarkdownEditor }>()
const emit = defineEmits<{ close: [] }>()
const wb = useWorkbenchStore()
const dialog = ref<HTMLDialogElement>()
const entries = shallowRef<RecoveryEntry[]>([])
const selected = ref('')
const snapshot = ref<string>()
const current = props.editor.getValue()
const error = ref('')
const busy = ref(true)
const full = ref(false)
const diff = computed(() => snapshot.value === undefined ? [] : compareRevision(current, snapshot.value))
const date = new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

async function choose(id: string) {
  selected.value = id
  snapshot.value = undefined
  error.value = ''
  busy.value = true
  try {
    const data = await window.$api.readRecovery(props.path, id)
    if (selected.value === id) {
      if (typeof data.content !== 'string' || data.id !== id) throw new Error()
      snapshot.value = data.content
    }
  }
  catch {
    if (selected.value === id) error.value = '这个版本已不可用，请选择其他版本。'
  }
  finally {
    if (selected.value === id) busy.value = false
  }
}

onMounted(async () => {
  dialog.value?.showModal()
  try {
    entries.value = await window.$api.listRecovery(props.path)
    const previous = entries.value.find(v => v.kind === 'draft') ?? entries.value[1] ?? entries.value[0]
    if (previous) await choose(previous.id)
    else busy.value = false
  }
  catch {
    error.value = '无法读取版本历史'
    busy.value = false
  }
})

function restore() {
  if (snapshot.value === undefined || !diff.value.length) return
  const editor = props.editor
  if (wb.docPath !== props.path || editor.getValue() !== current || editor.view.state.readOnly || wb.saving) {
    error.value = '当前文档已变更，请重新打开版本历史。'
    return
  }
  // No direct file write. Normal save will compare the last known disk fingerprint.
  wb.autosavePaused = true
  editor.view.dispatch(restoreRevision(editor.view.state.doc.length, snapshot.value))
  emit('close')
  nextTick(() => editor.focus())
}
</script>

<template>
  <dialog ref="dialog" role="dialog" aria-label="版本历史" @cancel="emit('close')" @click.self="emit('close')">
    <header>
      <strong>版本历史</strong>
      <span>{{ wb.docName }}</span>
      <button v-if="snapshot !== undefined" @click="full = !full">{{ full ? '查看差异' : '查看全文' }}</button>
    </header>
    <div class="versions">
      <nav aria-label="本地版本">
        <button v-for="(item, index) in entries" :key="item.id" :aria-pressed="selected === item.id" @click="choose(item.id)">
          {{ date.format(item.createdAt) }}
          <small>{{ item.kind === 'draft' ? '未保存草稿' : index === 0 ? '最近保存' : '历史版本' }}</small>
        </button>
      </nav>
      <section :key="selected" aria-live="polite">
        <p v-if="busy">正在读取…</p>
        <p v-else-if="error">{{ error }}</p>
        <p v-else-if="!entries.length">保存修改后，这里会显示本地版本。</p>
        <pre v-else-if="full || diff.length > 1500">{{ snapshot }}</pre>
        <p v-else-if="!diff.length">与当前正文相同</p>
        <template v-else>
          <div v-for="(row, i) in diff" :key="i" :class="row.kind">
            <small>{{ row.line }} {{ row.kind === 'add' ? '+' : row.kind === 'remove' ? '−' : ' ' }}</small>
            <pre>{{ row.text }}</pre>
          </div>
        </template>
      </section>
    </div>
    <footer>
      <span>{{ diff.length > 1500 ? '改动较多，已显示历史全文。' : '− 当前内容　+ 恢复后的内容' }}<br>恢复后可撤销，确认保存后才会写入文件。</span>
      <button @click="emit('close')">关闭</button>
      <button class="restore" :disabled="busy || !!error || !diff.length" @click="restore">恢复到编辑器</button>
    </footer>
  </dialog>
</template>

<style scoped>
dialog { margin: auto; width: min(820px, 94vw); color: var(--lb-fg); background: var(--lb-popover-bg); border: 1px solid var(--lb-border); border-radius: 14px; box-shadow: var(--lb-shadow); font: 14px/1.6 var(--lb-ui-font); }
dialog::backdrop { background: var(--lb-overlay); }
header,footer { display: flex; gap: 12px; align-items: center; padding: 14px 18px; }
strong,button { flex-shrink: 0; }
span,small { font-size: 12px; color: var(--lb-muted); }
span { margin-right: auto; overflow: hidden; text-overflow: ellipsis; }
header span { white-space: nowrap; }
.versions { display: grid; grid-template-columns: 174px 1fr; height: min(54vh, 490px); border-block: 1px solid var(--lb-border); }
nav,section { overflow: auto; padding: 12px; }
nav { background: var(--lb-sidebar-bg); }
nav button { width: 100%; font-size: 13px; text-align: left; font-variant-numeric: tabular-nums; padding: 10px; }
small { display: block; }
button { border-radius: 7px; padding: 6px 12px; }
button:hover,button[aria-pressed=true] { background: var(--lb-active); }
.restore { background: var(--lb-accent); color: var(--lb-accent-fg); }
.restore:hover { background: var(--lb-accent); opacity: .9; }
button:disabled { opacity: .4; }
section div { display: grid; grid-template-columns: 58px 1fr; padding: 3px 8px; }
section div small { text-align: right; padding-right: 12px; white-space: pre; font-family: var(--lb-mono); }
pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; min-width: 0; }
.remove { background: rgba(220,80,65,.12); }
.add { background: rgba(44,166,96,.14); }
</style>
