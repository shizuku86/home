import { describe, expect, it } from 'vitest'

import { isMenuItemOpen } from './new-menu-items'

describe('isMenuItemOpen', () => {
  it('opens the home on the home only', () => {
    expect(isMenuItemOpen('/', '/')).toBe(true)
    expect(isMenuItemOpen('/', '/library')).toBe(false)
    expect(isMenuItemOpen('/', '/profile')).toBe(false)
  })

  it('opens an item on its page and the pages under it', () => {
    expect(isMenuItemOpen('/library', '/library')).toBe(true)
    expect(isMenuItemOpen('/library', '/library/abc')).toBe(true)
    expect(isMenuItemOpen('/library', '/library-old')).toBe(false)
    expect(isMenuItemOpen('/search', '/library')).toBe(false)
  })
})
