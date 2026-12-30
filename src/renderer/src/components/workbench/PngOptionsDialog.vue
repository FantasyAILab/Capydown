<script setup lang="ts">
import { articleWidths, normalizePngOptions, type PngOptions } from '../../../../shared/png-options'
import ExportDialog from './ExportDialog.vue'

const emit = defineEmits<{ close: [], confirm: [options: PngOptions] }>()
const draft = reactive(normalizePngOptions())

function confirm() {
  emit('confirm', normalizePngOptions(draft))
  emit('close')
}
</script>

<template>
  <ExportDialog title="导出 PNG 长图" @close="emit('close')" @confirm="confirm">
    <label>版式
      <select v-model="draft.layout" autofocus>
        <option value="standard">标准文章 · {{ articleWidths.standard }} px</option>
        <option value="wechat">公众号 · {{ articleWidths.wechat }} px</option>
      </select>
    </label>
    <label>输出倍率
      <select v-model="draft.scale">
        <option v-for="scale in [1, 2, 3]" :key="scale" :value="scale">
          {{ scale }}× · 宽 {{ articleWidths[draft.layout] * scale }} px
        </option>
      </select>
    </label>
    <label>分段高度
      <select v-model="draft.sliceHeight">
        <option :value="0">不分段</option>
        <option :value="4000">最多 4000 px</option>
        <option :value="6000">最多 6000 px</option>
      </select>
    </label>
    <p v-if="draft.sliceHeight">超过所选高度时，图片将依次保存为「文章-1.png」「文章-2.png」等。</p>
  </ExportDialog>
</template>

<style scoped>
p { color: var(--lb-muted); font-size: 12px; line-height: 1.6; }
</style>
