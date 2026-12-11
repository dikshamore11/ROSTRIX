import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

// Unit / scenario tests for the scheduling engine and business rules.
// Services run in Node against an in-memory localStorage (tests/setup.ts).
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    testTimeout: 60_000,
  },
})
