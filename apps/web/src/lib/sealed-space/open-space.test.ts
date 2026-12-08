import type { ApiInit } from '../api/api-fetch'
import { describe, expect, it, vi } from 'vitest'

import { openSpace } from './open-space'
import type { SpaceVault } from './open-space'

/** A vault, a server that records the first audience, and a counter of makes. */
function world({ failPosts = 0 } = {}) {
  let vault: SpaceVault = { audiences: {} }
  let recorded: string | null = null
  let posts = 0
  let made = 0
  const fetch = vi.fn(async (_path: string, init?: ApiInit) => {
    if (init?.method === 'POST') {
      posts++
      if (posts <= failPosts) return new Response(null, { status: 503 })
      const { audienceId } = init.json as { audienceId: string }
      recorded ??= audienceId
    }
    return Response.json({ audienceId: recorded })
  })
  const deps = {
    space: 'items' as const,
    user: 'u1',
    readVault: () => structuredClone(vault),
    updateVault: async (change: (v: SpaceVault) => SpaceVault | undefined) => {
      const next = change(structuredClone(vault))
      if (next) vault = next
    },
    make: async () => {
      const id = `a${++made}`
      vault = { ...vault, audiences: { ...vault.audiences, [id]: {} } }
      return id
    },
    fetch,
  }
  return {
    deps,
    vault: () => vault,
    made: () => made,
    record: (id: string) => (recorded = id),
  }
}

describe('opening a space', () => {
  it('makes one audience the first time, and keeps it in the vault', async () => {
    const w = world()
    expect(await openSpace(w.deps)).toBe('a1')
    expect(w.vault().items?.audienceId).toBe('a1')
    expect(w.vault().pendingSpaces).toEqual({})
    // Kept: the server is not asked again.
    w.deps.fetch.mockClear()
    expect(await openSpace(w.deps)).toBe('a1')
    expect(w.deps.fetch).not.toHaveBeenCalled()
  })

  it('opens once when asked twice at the same time', async () => {
    const w = world()
    const [first, second] = await Promise.all([
      openSpace(w.deps),
      openSpace(w.deps),
    ])
    expect([first, second]).toEqual(['a1', 'a1'])
    expect(w.made()).toBe(1)
  })

  it('uses the same audience again when recording it failed', async () => {
    const w = world({ failPosts: 2 })
    await expect(openSpace(w.deps)).rejects.toThrow()
    await expect(openSpace(w.deps)).rejects.toThrow()
    expect(w.vault().pendingSpaces?.items).toBe('a1')
    expect(await openSpace(w.deps)).toBe('a1')
    expect(w.made()).toBe(1)
  })

  it('takes the audience another device recorded first', async () => {
    const w = world()
    await w.deps.make()
    w.record('a1')
    expect(await openSpace(w.deps)).toBe('a1')
    expect(w.made()).toBe(1)
  })

  it('refuses an audience this user does not own', async () => {
    const w = world()
    w.record('someone-else')
    await expect(openSpace(w.deps)).rejects.toThrow(/does not own/)
    expect(w.vault().items).toBeUndefined()
  })
})
