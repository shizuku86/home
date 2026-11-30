import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const api = createRequire(new URL('../apps/api/package.json', import.meta.url))
const kit = createRequire(api.resolve('drizzle-kit'))
const loader = createRequire(kit.resolve('@esbuild-kit/esm-loader'))
const core = loader('@esbuild-kit/core-utils')

describe('Drizzle legacy loader compatibility with the scoped esbuild update', () => {
  it('loads TypeScript configuration and produces a source map', () => {
    const filename = new URL('../apps/api/drizzle.config.ts', import.meta.url)
      .pathname
    const output = core.transformSync(
      "export default { dialect: 'sqlite' as const, schema: ['./src/db/auth-schema.ts'] };",
      filename,
    )
    const module = { exports: {} }
    runInNewContext(output.code, { module, exports: module.exports })
    expect(module.exports.default).toEqual({
      dialect: 'sqlite',
      schema: ['./src/db/auth-schema.ts'],
    })
    // The loader returns a map object from disk cache and JSON on a fresh transform.
    const map =
      typeof output.map === 'string' ? JSON.parse(output.map) : output.map
    expect(map).toMatchObject({ version: 3 })
  })
})
