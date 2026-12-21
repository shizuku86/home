import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, 'e2e/**'],
    // The page text the pages import (docs/text.md).
    globalSetup: ['apps/web/scripts/text-setup.ts'],
  },
})
