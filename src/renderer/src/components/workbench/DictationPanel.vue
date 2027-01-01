<script setup lang="ts">
import type { MarkdownEditor } from '@renderer/editor'
import { isolateHistory } from '@codemirror/commands'
import { cleanAIError, hasAIConfig, openAISettings } from '@renderer/composables/useProofread'
import { dictationPrompt, parseDictation, trackDictation } from '@renderer/editor/dictation'
import { Sparkles, X } from 'lucide-vue-next'

const props = defineProps<{ editor: MarkdownEditor | null, path: string, tick: number, historyOpen: boolean }>()
const active = ref(false)
const original = ref('')
const preview = ref('')
const error = ref('')
const busy = ref(false)
const needsConfig = ref(false)
let range = { from: 0, to: 0 }
let revision = 0
let unsubscribe: (() => void) | undefined

function invalidate() {
  revision++
  busy.value = false
  preview.value = ''
  error.value = ''
  needsConfig.value = false
}

function close() {
  unsubscribe?.()
  unsubscribe = undefined
  active.value = false
  original.value = ''
  invalidate()
}

watch(() => [props.editor, props.path, props.tick, props.historyOpen], close, { flush: 'sync' })
onBeforeUnmount(close)

function start() {
  close()
  const editor = props.editor
  if (!editor) return
  const from = editor.view.state.selection.main.head
  range = { from, to: from }
  active.value = true
  unsubscribe = editor.onUpdate((update) => {
    if (!update.docChanged) return
    const next = trackDictation(range, update.changes)
    if (!next || update.state.readOnly || update.transactions.some(tr => tr.isUserEvent('undo') || tr.isUserEvent('redo'))) {
      close()
      return
    }
    invalidate()
    range = next
    original.value = update.state.sliceDoc(range.from, range.to)
  })
}

defineExpose({ start, close })

async function organize() {
  if (!original.value.trim() || busy.value || props.editor?.view.composing) return
  invalidate()
  const request = revision
  busy.value = true
  try {
    const configured = await hasAIConfig()
    if (request !== revision) return
    if (!configured) {
      needsConfig.value = true
      return
    }
    const reply = await window.$api.aiGenerateText(original.value, {
      systemPrompt: dictationPrompt, temperature: 0.2, maxTokens: 4096,
    })
    if (request === revision) preview.value = parseDictation(reply)
  }
  catch (e) {
    if (request === revision) error.value = cleanAIError(e)
  }
  finally {
    if (request === revision) busy.value = false
  }
}

function apply() {
  const view = props.editor?.view
  const { from, to } = range
  if (!view || !preview.value || view.state.readOnly || view.composing || view.state.sliceDoc(from, to) !== original.value)
    return
  let insert = preview.value.replace(/\r\n?/g, '\n')
  // Separate block markup from existing prose when dictating mid-paragraph.
  if (/\n|^(?:#{1,6}|[-*+]|\d+[.)]|>)\s/.test(insert)) {
    if (view.state.doc.lineAt(from).from < from) insert = '\n\n' + insert
    if (view.state.doc.lineAt(to).to > to) insert += '\n\n'
  }
  close()
  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor: from + insert.length },
    annotations: isolateHistory.of('full'),
    scrollIntoView: true,
  })
  view.focus()
}
</script>

<template>
  <section v-if="active" class="dictation" aria-label="智能口述">
    <header>
      <strong>{{ preview ? 'Markdown 预览' : '智能口述' }}</strong>
      <button aria-label="关闭并保留原文" @click="close"><X :size="15" /></button>
    </header>
    <pre v-if="preview">{{ preview }}</pre>
    <details v-if="original.trim()">
      <summary>本次口述 · {{ original.length }} 字</summary>
      <pre>{{ original }}</pre>
    </details>
    <p v-if="needsConfig">原文已保留。<button class="link" @click="openAISettings">配置 AI</button> 后即可整理。</p>
    <p v-else-if="error" role="alert">{{ error }}</p>
    <p v-else-if="!preview && !busy">{{ original.trim() ? '结束系统听写后再选择。仅在整理时发送本次口述。' : '请在光标处听写，说完后结束系统听写。' }}</p>
    <footer>
      <button @click="close">保留原文</button>
      <button v-if="preview" class="primary" @click="apply">采用 Markdown</button>
      <button v-else class="primary" :disabled="busy || !original.trim()" @click="organize">
        <Sparkles :size="14" />{{ busy ? '整理中…' : error ? '重新整理' : 'AI 整理' }}
      </button>
    </footer>
  </section>
</template>

<style scoped>
.dictation {
  position: absolute;
  right: 16px;
  bottom: calc(var(--lb-status-height) + 8px);
  z-index: 9;
  width: min(340px, calc(100% - 32px));
  max-height: 70%;
  overflow: auto;
  padding: 14px 16px;
  background: var(--lb-bg);
  color: var(--lb-fg);
  border: 1px solid var(--lb-border);
  box-shadow: var(--lb-shadow);
  border-radius: 12px;
  font-size: 13px;
  line-height: 1.6;
}
header, footer, button { display: flex; align-items: center; gap: 6px; }
header { justify-content: space-between; }
footer { justify-content: flex-end; margin-top: 12px; }
button, summary { cursor: pointer; }
button { color: inherit; }
footer button { padding: 5px 10px; border-radius: 6px; }
button:hover { background: var(--lb-accent-soft); }
.primary { background: var(--lb-accent); color: var(--lb-accent-fg); }
.primary:hover { background: var(--lb-accent); opacity: .85; }
button:disabled { opacity: .45; cursor: default; }
p, details { margin-top: 8px; color: var(--lb-muted); font-size: 12px; }
.link { display: inline; text-decoration: underline; }
pre {
  margin-top: 8px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 22vh;
  overflow: auto;
  background: var(--lb-sidebar-bg);
  padding: 10px;
  border-radius: 6px;
  font: inherit;
}
</style>
