import { describe, expect, it, vi } from 'vitest'
import { reloadForNewBuild } from './reload-for-new-build'
import type { ReloadEnv } from './reload-for-new-build'

function env(overrides: Partial<ReloadEnv> = {}) {
  const stored = new Map<string, string>()
  const reload = vi.fn()
  const value: ReloadEnv = {
    online: true,
    storage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, text) => void stored.set(key, text),
    },
    reload,
    now: 1_000_000,
    ...overrides,
  }
  return { value, reload }
}

describe('reloadForNewBuild', () => {
  it('reloads once, and not again within a minute', () => {
    const { value, reload } = env()
    expect(reloadForNewBuild(value)).toBe(true)
    expect(reloadForNewBuild({ ...value, now: value.now + 59_999 })).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(reloadForNewBuild({ ...value, now: value.now + 60_000 })).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('does not reload offline', () => {
    const { value, reload } = env({ online: false })
    expect(reloadForNewBuild(value)).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload when it cannot remember that it did', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => undefined,
    }
    const { value, reload } = env({ storage: blocked })
    expect(reloadForNewBuild(value)).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})
