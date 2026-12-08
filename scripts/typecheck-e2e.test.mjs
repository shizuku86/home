import { describe, expect, it } from 'vitest'
import { ownErrors } from './typecheck-e2e.mjs'

describe('ownErrors', () => {
  it('keeps the tests’ errors with their explanation', () => {
    const output = [
      "e2e/a.spec.ts(1,2): error TS2345: Argument of type 'A' is not assignable.",
      "  Property 'b' is missing.",
      "playwright.config.ts(3,4): error TS2304: Cannot find name 'x'.",
    ].join('\n')
    expect(ownErrors(output)).toEqual([
      "e2e/a.spec.ts(1,2): error TS2345: Argument of type 'A' is not assignable.\n  Property 'b' is missing.",
      "playwright.config.ts(3,4): error TS2304: Cannot find name 'x'.",
    ])
  })

  it('leaves the apps’ and packages’ files to their own projects', () => {
    const output = [
      'apps/api/src/blobs.ts(28,69): error TS2345: Argument of type…',
      "  Type 'A' is not assignable to type 'B'.",
      String.raw`packages\e2ee\src\index.ts(1,1): error TS2304: Cannot find name…`,
      'e2e/b.spec.ts(5,6): error TS7006: Parameter implicitly any.',
    ].join('\n')
    expect(ownErrors(output)).toEqual([
      'e2e/b.spec.ts(5,6): error TS7006: Parameter implicitly any.',
    ])
  })

  it('counts an error with no file', () => {
    expect(
      ownErrors("error TS2688: Cannot find type definition file for 'x'."),
    ).toHaveLength(1)
  })
})
