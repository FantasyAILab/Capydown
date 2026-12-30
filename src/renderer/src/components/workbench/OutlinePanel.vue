<script setup lang="ts">
import { ChevronDown, ChevronRight } from 'lucide-vue-next'
import { outlineTree, toggleHeading, visibleHeadings } from '@renderer/editor/outline'
import { useWorkbenchStore } from '@renderer/stores/workbench'

const emit = defineEmits<{ jump: [line: number] }>()
const wb = useWorkbenchStore()

const collapsed = reactive(new Set<string>())
const tree = computed(() => outlineTree(wb.outline))
const rows = computed(() => visibleHeadings(tree.value, collapsed))
const parents = computed(() => visibleHeadings(tree.value, new Set()).filter(n => n.children.length))
const active = computed(() => {
  // A hidden active heading is represented by its nearest visible ancestor.
  let index = -1
  for (const row of rows.value) {
    if (row.index > wb.activeHeading) break
    index = row.index
  }
  return index
})

function collapseAll() {
  for (const node of parents.value) collapsed.add(node.key)
}

watch(() => wb.docPath, () => collapsed.clear())
watch(parents, (nodes) => {
  const keys = new Set(nodes.map(n => n.key))
  for (const key of collapsed) {
    if (!keys.has(key)) collapsed.delete(key)
  }
})

const listRef = ref<HTMLElement>()

// 当前标题滚动到可见区域
watch([active, () => wb.sidebarTab, () => wb.sidebarOpen], async ([idx]) => {
  await nextTick()
  const el = listRef.value?.querySelector<HTMLElement>(`[data-idx="${idx}"]`)
  el?.scrollIntoView({ block: 'nearest' })
})
</script>

<template>
  <div class="lb-outline">
    <div v-if="parents.length" class="lb-outline-tools">
      <button :disabled="!collapsed.size" @click="collapsed.clear()">全部展开</button>
      <button :disabled="collapsed.size === parents.length" @click="collapseAll">全部折叠</button>
    </div>
    <ul v-if="rows.length" ref="listRef" class="lb-outline-list">
      <li
        v-for="item in rows"
        :key="item.key"
        :data-idx="item.index"
        class="lb-outline-item"
        :class="{ 'is-active': item.index === active, 'is-l0': !item.depth }"
        :style="{ paddingLeft: `${6 + item.depth * 14}px` }"
      >
        <button
          v-if="item.children.length"
          class="lb-outline-toggle"
          :aria-expanded="!collapsed.has(item.key)"
          :aria-label="(collapsed.has(item.key) ? '展开' : '折叠') + item.text"
          @click="toggleHeading(collapsed, item.key)"
        >
          <ChevronRight v-if="collapsed.has(item.key)" :size="14" />
          <ChevronDown v-else :size="14" />
        </button>
        <span v-else class="lb-outline-toggle" />
        <button class="lb-outline-jump" :title="item.text" @click="emit('jump', item.line)">
          {{ item.text || '（空标题）' }}
        </button>
      </li>
    </ul>
    <div v-else class="lb-outline-empty">
      <p>文档中还没有标题</p>
      <p class="hint">
        用 <kbd>#</kbd> 开头的行写标题，这里会自动生成大纲
      </p>
    </div>
  </div>
</template>

<style scoped>
.lb-outline {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px 8px 24px;
}

.lb-outline-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.lb-outline-tools {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding: 4px 8px 10px;
  font-size: 12px;
  color: var(--lb-sidebar-fg);
}
.lb-outline-tools button:disabled { color: var(--lb-faint); }
.lb-outline-toggle { flex: 0 0 20px; display: grid; place-items: center; }
.lb-outline-jump { flex: 1; text-align: left; overflow: hidden; text-overflow: ellipsis; }

.lb-outline-item {
  display: flex;
  position: relative;
  font-size: 13px;
  line-height: 1.45;
  padding-top: 5px;
  padding-bottom: 5px;
  padding-right: 10px;
  border-radius: 6px;
  color: var(--lb-sidebar-fg);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background-color 0.12s, color 0.12s;
}

.lb-outline-item.is-l0 {
  font-weight: 600;
}

.lb-outline-item:hover {
  background: var(--lb-hover);
}

.lb-outline-item.is-active {
  color: var(--lb-fg-strong);
  background: var(--lb-active);
}

.lb-outline-item.is-active::before {
  content: '';
  position: absolute;
  left: 3px;
  top: 7px;
  bottom: 7px;
  width: 2px;
  border-radius: 2px;
  background: var(--lb-fg-strong);
}

.lb-outline-empty {
  padding: 32px 16px;
  text-align: center;
  font-size: 13px;
  color: var(--lb-muted);
}

.lb-outline-empty .hint {
  margin-top: 6px;
  font-size: 12px;
  color: var(--lb-faint);
}

.lb-outline-empty kbd {
  font-family: var(--lb-mono);
  padding: 0 4px;
  border-radius: 3px;
  background: var(--lb-hover);
}
</style>
