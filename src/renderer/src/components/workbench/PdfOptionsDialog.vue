<script setup lang="ts">
import { useStorage } from '@vueuse/core'
import { marginMm, normalizePdfOptions, paperSizes, type PdfOptions } from '../../../../shared/pdf-options'
import ExportDialog from './ExportDialog.vue'

const emit = defineEmits<{ close: [], confirm: [options: PdfOptions] }>()
const saved = useStorage('lb-pdf-options', normalizePdfOptions())
const draft = reactive(normalizePdfOptions(saved.value))
const effective = computed(() => normalizePdfOptions(draft))
const labels = { normal: '普通', narrow: '窄', wide: '宽', none: '无' }

function confirm() {
  const options = normalizePdfOptions(draft)
  saved.value = options
  emit('confirm', options)
  emit('close')
}
</script>

<template>
  <ExportDialog title="导出 PDF" @close="emit('close')" @confirm="confirm">
    <label>纸张
      <select v-model="draft.paper" autofocus>
        <option v-for="paper in paperSizes" :key="paper">{{ paper }}</option>
      </select>
    </label>
    <label>方向
      <select v-model="draft.landscape">
        <option :value="false">纵向</option>
        <option :value="true">横向</option>
      </select>
    </label>
    <label>页边距
      <select v-model="draft.margin">
        <option v-for="(mm, key) in marginMm" :key="key" :value="key">{{ labels[key] }} · {{ mm }} mm</option>
      </select>
    </label>
    <label>页眉页脚（文档标题）
      <input :checked="effective.headerFooter" @change="draft.headerFooter = !draft.headerFooter" type="checkbox" :disabled="draft.margin === 'none'">
    </label>
    <label>页码（当前页 / 总页数）
      <input :checked="effective.pageNumbers" @change="draft.pageNumbers = !draft.pageNumbers" type="checkbox" :disabled="!effective.headerFooter">
    </label>
  </ExportDialog>
</template>
