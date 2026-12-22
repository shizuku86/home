import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearStored, readStored, writeStored } from './stored'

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

describe('stored values', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      sessionStorage: new MemoryStorage(),
      localStorage: new MemoryStorage(),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('keeps how the device is set up through a sign-out', () => {
    writeStored('device', 'text-size', 'larger')
    writeStored('local', 'list', 'covers')
    writeStored('session', 'draft', 'text')
    clearStored()
    expect(readStored('device', 'text-size')).toBe('larger')
    expect(readStored('local', 'list')).toBeUndefined()
    expect(readStored('session', 'draft')).toBeUndefined()
  })

  it('keeps the device apart from the same key kept for the user', () => {
    writeStored('device', 'same', 'device')
    writeStored('local', 'same', 'user')
    expect(readStored('device', 'same')).toBe('device')
    expect(readStored('local', 'same')).toBe('user')
    writeStored('device', 'same', undefined)
    expect(readStored('device', 'same')).toBeUndefined()
    expect(readStored('local', 'same')).toBe('user')
  })
})
