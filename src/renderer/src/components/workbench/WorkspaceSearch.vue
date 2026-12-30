<script setup lang="ts">
import { Search, X } from 'lucide-vue-next'
import type { WorkspaceMatch, WorkspaceResults } from '../../../../shared/workspace-search'

const props = defineProps<{ root: string, flushSave: () => Promise<boolean> }>()
const emit = defineEmits<{ close: [], choose: [path: string, match: WorkspaceMatch] }>()
const dialog = ref<HTMLDialogElement>()
const query = reactive({ text: '', caseSensitive: false, wholeWord: false, regex: false })
const results = shallowRef<WorkspaceResults>()
const status = ref('')
const options = [
  { key: 'caseSensitive', label: '区分大小写', icon: 'Aa' },
  { key: 'wholeWord', label: '全字匹配', icon: 'Ab' },
  { key: 'regex', label: '正则表达式', icon: '.*' },
] as const

onMounted(() => dialog.value?.showModal())
watch(() => ({ root: props.root, ...query }), ({ root, ...input }, _, cleanup) => {
  results.value = undefined
  status.value = !root ? '请先打开工作区' : '输入文字以搜索工作区中的 Markdown 文件'
  if (!root || !input.text.trim()) return
  status.value = '正在搜索…'
  let stale = false
  let pending = false
  const timer = setTimeout(async () => {
    try {
      if (!await props.flushSave()) {
        if (!stale) status.value = '请先保存当前文件'
        return
      }
      if (stale) return
      pending = true
      const data = await window.$api.searchWorkspace(root, input)
      if (stale || !data) return
      results.value = data
      const count = data.files.reduce((sum, file) => sum + file.matches.length, 0)
      status.value = count ? `${data.files.length} 个文件 · ${count} 处匹配` : '未找到匹配项'
      if (data.truncated) status.value += `（仅显示前 ${count} 处）`
      if (data.skipped) status.value += ` · 已跳过 ${data.skipped} 个过大或不可读的项目`
    }
    catch {
      if (!stale) status.value = input.regex ? '搜索失败，请检查正则表达式或缩小范围' : '搜索失败，请检查工作区或重试'
    }
    finally {
      pending = false
    }
  }, 220)
  cleanup(() => {
    clearTimeout(timer)
    stale = true
    if (pending) void window.$api.searchWorkspace(root, null)
  })
}, { immediate: true })

function firstMatch() {
  const first = results.value?.files[0]
  if (first) emit('choose', first.path, first.matches[0])
}
</script>

<template>
  <dialog ref="dialog" aria-label="在工作区中查找" @cancel="emit('close')" @click.self="emit('close')">
    <div class="search-bar">
      <Search class="size-4" />
      <input
        v-model="query.text" autofocus spellcheck="false" placeholder="在工作区中查找…"
        aria-label="搜索正文" @keydown.enter="!$event.isComposing && firstMatch()"
      >
      <button
        v-for="option in options" :key="option.key"
        :title="option.label" :aria-label="option.label" :aria-pressed="query[option.key]"
        @click="query[option.key] = !query[option.key]"
      >
        {{ option.icon }}
      </button>
      <button aria-label="关闭" @click="emit('close')"><X class="size-4" /></button>
    </div>
    <p role="status">{{ status }}</p>
    <div class="results">
      <section v-for="file in results?.files" :key="file.path">
        <h3>{{ file.relativePath }} · {{ file.matches.length }}</h3>
        <button
          v-for="match in file.matches" :key="match.line + ':' + match.column"
          @click="emit('choose', file.path, match)"
        >
          <span>{{ match.line }}</span>
          <code>{{ match.before }}<mark>{{ match.hit }}</mark>{{ match.after }}</code>
        </button>
      </section>
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  margin: 12vh auto auto;
  width: min(680px, 92vw);
  padding: 0;
  background: var(--lb-popover-bg);
  border: 1px solid var(--lb-border-strong);
  border-radius: 10px;
  box-shadow: var(--lb-shadow);
  font: 14px var(--lb-ui-font);
  color: var(--lb-fg);
}
dialog::backdrop { background: var(--lb-overlay); }
.search-bar, button { display: flex; align-items: center; gap: 8px; }
.search-bar { padding: 12px; border-bottom: 1px solid var(--lb-border); }
input { flex: 1; min-width: 0; background: transparent; padding: 4px; }
button { padding: 5px 8px; border-radius: 4px; }
button:hover, button:focus-visible { background: var(--lb-hover); }
button[aria-pressed=true], mark { background: var(--lb-selection); color: var(--lb-fg-strong); }
p, h3 { padding: 8px 14px; overflow-wrap: anywhere; }
p, span { color: var(--lb-muted); font-size: 12px; }
.results { max-height: 56vh; overflow-y: auto; }
.results button { width: 100%; text-align: left; align-items: baseline; }
h3 { background: var(--lb-hover); font-weight: 600; }
span { min-width: 4ch; text-align: right; }
code { white-space: pre-wrap; overflow-wrap: anywhere; font: 13px/1.55 var(--lb-mono); }
mark { font-weight: 700; }
</style>
