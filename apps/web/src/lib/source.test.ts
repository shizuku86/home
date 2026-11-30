import { describe, expect, it } from 'vitest'

import { deployedCommit } from './source'

describe('deployedCommit', () => {
  it('accepts a full commit hash', () => {
    const sha = '0125c29' + 'a'.repeat(33)
    expect(deployedCommit(sha)).toBe(sha)
  })

  it('reads anything else as no commit', () => {
    for (const value of [undefined, '', 'local', '0125c29', 'A'.repeat(40)])
      expect(deployedCommit(value)).toBeUndefined()
  })
})
