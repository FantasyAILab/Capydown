<script setup lang="ts">
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [], confirm: [] }>()
const dialog = ref<HTMLDialogElement>()
onMounted(() => dialog.value?.showModal())
</script>

<template>
  <dialog ref="dialog" :aria-label="title" role="dialog" @cancel="emit('close')" @click.self="emit('close')">
    <form @submit.prevent="emit('confirm')">
      <h2>{{ title }}</h2>
      <slot />
      <footer>
        <button type="button" @click="emit('close')">取消</button>
        <button type="submit">选择保存位置…</button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
dialog {
  margin: auto;
  padding: 0;
  width: min(390px, 92vw);
  color: var(--lb-fg);
  background: var(--lb-popover-bg);
  border: 1px solid var(--lb-border-strong);
  border-radius: 12px;
  box-shadow: var(--lb-shadow);
  font: 14px var(--lb-ui-font);
}
dialog::backdrop { background: var(--lb-overlay); }
form { display: grid; padding: 22px; gap: 16px; }
h2 { font-size: 17px; font-weight: 600; margin-bottom: 4px; }
:slotted(label) { display: flex; justify-content: space-between; align-items: center; }
:slotted(select), button {
  color: inherit;
  background: var(--lb-popover-bg);
  border: 1px solid var(--lb-border-strong);
  border-radius: 6px;
  padding: 6px 10px;
}
:slotted(select) { width: 55%; }
:slotted(label:has(:disabled)) { color: var(--lb-muted); }
footer { display: flex; justify-content: flex-end; gap: 8px; padding-top: 16px; border-top: 1px solid var(--lb-border); }
button[type=submit] { background: var(--lb-fg); color: var(--lb-popover-bg); }
button:hover { opacity: .8; }
</style>
