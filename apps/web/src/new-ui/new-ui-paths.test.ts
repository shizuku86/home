import { describe, expect, it } from 'vitest'
import { inNewUi, inOldUi } from './new-ui-paths'

describe('the pages of each UI', () => {
  it('are the old ones under /old only', () => {
    expect(inOldUi('/old')).toBe(true)
    expect(inOldUi('/old/library')).toBe(true)
    expect(inOldUi('/older')).toBe(false)
    expect(inOldUi('/library')).toBe(false)
  })
  it('are the new ones everywhere else, but the login and an invite', () => {
    expect(inNewUi('/')).toBe(true)
    expect(inNewUi('/life/sleep')).toBe(true)
    expect(inNewUi('/older')).toBe(true)
    expect(inNewUi('/old/library')).toBe(false)
    expect(inNewUi('/login')).toBe(false)
    expect(inNewUi('/i/abc')).toBe(false)
  })
})
