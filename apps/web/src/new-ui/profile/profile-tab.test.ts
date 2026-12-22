import { describe, expect, it } from 'vitest'

import { parseProfileTab } from './profile-tab'

describe('parseProfileTab', () => {
  it('reads a known tab', () => {
    expect(parseProfileTab('shelf')).toBe('shelf')
    expect(parseProfileTab('sleep')).toBe('sleep')
  })

  it('falls back to the first tab', () => {
    expect(parseProfileTab(undefined)).toBe('monologue')
    expect(parseProfileTab('posts')).toBe('monologue')
    expect(parseProfileTab(['shelf'])).toBe('monologue')
  })
})
