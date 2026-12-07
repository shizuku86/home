import { describe, expect, it } from 'vitest'
import { isStaleBuildError } from './stale-build-error'

describe('isStaleBuildError', () => {
  it('knows each browser’s wording for a missing split file', () => {
    for (const message of [
      'Failed to fetch dynamically imported module: https://example.com/assets/a-1.js',
      'error loading dynamically imported module: https://example.com/assets/a-1.js',
      'Importing a module script failed.',
      'Unable to preload CSS for /assets/a-1.css',
    ])
      expect(isStaleBuildError(new TypeError(message))).toBe(true)
  })

  it('leaves other errors alone', () => {
    expect(isStaleBuildError(new Error('Not found'))).toBe(false)
    expect(isStaleBuildError(undefined)).toBe(false)
  })
})
