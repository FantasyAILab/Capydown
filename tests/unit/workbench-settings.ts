import { useStorage } from '@vueuse/core'
import { createPinia } from 'pinia'
import { vi } from 'vitest'
import { computed, ref, shallowRef, watch } from 'vue'
import { useWorkbenchStore } from '../../src/renderer/src/stores/workbench'

export function workbenchSettings(data = new Map<string, string>()) {
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  }
  const prefersDark = ref(false)
  for (const [name, fn] of Object.entries({ computed, ref, shallowRef, watch, usePreferredDark: () => prefersDark }))
    vi.stubGlobal(name, fn)
  vi.stubGlobal('useStorage', (key: string, initial: unknown) => useStorage(key, initial, storage))
  const restart = () => useWorkbenchStore(createPinia())
  return { wb: restart(), restart, prefersDark, data }
}
