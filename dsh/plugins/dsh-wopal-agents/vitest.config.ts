import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const __dirname = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  resolve: {
    alias: {
      '@deepseek-ai/dsh-client-ui-primitives/client': resolve(__dirname, 'test/helpers/mock-primitives.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['test/**/*.spec.ts', 'test/**/*.spec.tsx'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
})
