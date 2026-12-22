import { describe, expect, it } from 'vitest'

import { isMenuItemOpen } from './new-menu-items'

describe('isMenuItemOpen', () => {
  it('opens the home on the home only', () => {
    expect(isMenuItemOpen('/new', '/new')).toBe(true)
    expect(isMenuItemOpen('/new', '/new/library')).toBe(false)
    expect(isMenuItemOpen('/new', '/new/profile')).toBe(false)
  })

  it('opens an item on its page and the pages under it', () => {
    expect(isMenuItemOpen('/new/library', '/new/library')).toBe(true)
    expect(isMenuItemOpen('/new/library', '/new/library/abc')).toBe(true)
    expect(isMenuItemOpen('/new/library', '/new/library-old')).toBe(false)
    expect(isMenuItemOpen('/new/search', '/new/library')).toBe(false)
  })
})
