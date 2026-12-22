import { describe, expect, it } from 'vitest'

import { parseProfileTab } from './profile-tab'

describe('parseProfileTab', () => {
  it('reads a known tab', () => {
    expect(parseProfileTab('sleep')).toBe('sleep')
    expect(parseProfileTab('liked')).toBe('liked')
  })

  it('falls back to the first tab', () => {
    expect(parseProfileTab(undefined)).toBe('monologue')
    expect(parseProfileTab('posts')).toBe('monologue')
    expect(parseProfileTab(['sleep'])).toBe('monologue')
    // The shelf is in the library, from the menu, not on the profile.
    expect(parseProfileTab('shelf')).toBe('monologue')
  })
})
