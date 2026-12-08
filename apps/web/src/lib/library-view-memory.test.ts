import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  forgetListView,
  recallListView,
  rememberListView,
} from './library-view-memory'
import { clearStored } from './stored'

/** A Storage whose keys are its own properties, as the browser's are. */
class MemoryStorage {
  getItem(key: string): string | null {
    return Object.hasOwn(this, key)
      ? (this as unknown as Record<string, string>)[key]
      : null
  }
  setItem(key: string, value: string) {
    ;(this as unknown as Record<string, string>)[key] = value
  }
  removeItem(key: string) {
    delete (this as unknown as Record<string, string>)[key]
  }
}

describe('library view memory', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      sessionStorage: new MemoryStorage(),
      localStorage: new MemoryStorage(),
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('keeps the view in the tab until it is forgotten', () => {
    rememberListView({ query: '鬼' } as never)
    expect(recallListView()).toEqual({ query: '鬼' })
    forgetListView()
    expect(recallListView()).toBeNull()
  })

  it('is forgotten on signing out, with all else kept for the user', () => {
    rememberListView({ query: '鬼' } as never)
    clearStored()
    expect(recallListView()).toBeNull()
  })
})
