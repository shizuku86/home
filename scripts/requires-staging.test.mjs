import { describe, expect, it } from 'vitest'
import { requiresStaging, requiresZap } from './requires-staging.mjs'

describe('staging scope', () => {
  it.each([
    '.github/workflows/ci.yml',
    'apps/api/migrations/0009_test.sql',
    'apps/api/src/auth.ts',
    'apps/api/wrangler.jsonc',
    'apps/web/src/server/security.ts',
    'apps/web/src/lib/auth-client.ts',
    'scripts/requires-staging.mjs',
  ])('requires staging for %s', (path) =>
    expect(requiresStaging([path])).toBe(true),
  )

  it('keeps ordinary UI and documentation changes on the fast path', () => {
    expect(
      requiresStaging(['apps/web/src/routes/index.tsx', 'docs/readme.md']),
    ).toBe(false)
  })
})

describe('ZAP scope', () => {
  it.each([
    'apps/api/src/auth.ts',
    'apps/api/src/index.ts',
    'apps/api/src/worker.ts',
    'apps/web/src/lib/auth-client.ts',
    'apps/web/src/server/security.ts',
    'security/zap-exceptions.json',
    'scripts/zap-severity-gate.mjs',
    // Changing the decision itself always runs the scans.
    'scripts/requires-staging.mjs',
    '.github/workflows/deploy-staging.yml',
  ])('scans when %s changes', (path) => expect(requiresZap([path])).toBe(true))

  it.each([
    // Staged, but they do not change what an attacker can reach.
    'apps/api/migrations/0013_new_tables.sql',
    'apps/api/wrangler.jsonc',
    '.github/workflows/ci.yml',
    // Ordinary feature work.
    'apps/api/src/releases.ts',
    'apps/web/src/routes/library.tsx',
  ])('skips the scans for %s', (path) =>
    expect(requiresZap([path])).toBe(false),
  )
})
