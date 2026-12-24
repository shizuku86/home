import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, 'e2e/**'],
    // The page text the pages import (docs/text.md).
    globalSetup: ['scripts/text-setup.ts'],
    // Key derivation (Argon2id), the encryption tests and the scan of
    // every source file take one to three seconds alone; with the whole
    // suite running at once on a busy machine they passed the default
    // five, and `pnpm check` failed on tests that had not changed.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
})
