import { katexDefine } from './scripts/katex-css'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: katexDefine,
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})
