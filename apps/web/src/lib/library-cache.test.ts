import { describe, expect, it, vi } from 'vitest'
import { createLibraryCache } from './library-cache'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('library session cache', () => {
  it('retains data across subscriptions and deduplicates background reads', async () => {
    const next = deferred<string[]>()
    const fetchBooks = vi
      .fn()
      .mockResolvedValueOnce(['first'])
      .mockReturnValueOnce(next.promise)
    const cache = createLibraryCache<string[]>(fetchBooks)
    const unsubscribe = cache.subscribe(() => {})
    await cache.load()
    unsubscribe()
    const unsubscribeAgain = cache.subscribe(() => {})
    const refresh = cache.load()
    expect(cache.load()).toBe(refresh)
    expect(cache.getSnapshot().data).toEqual(['first'])
    next.resolve(['updated'])
    await refresh
    expect(cache.getSnapshot().data).toEqual(['updated'])
    expect(fetchBooks).toHaveBeenCalledTimes(2)
    unsubscribeAgain()
  })

  it('discards reads started before a mutation even if they finish last', async () => {
    const old = deferred<string[]>()
    const fresh = deferred<string[]>()
    const cache = createLibraryCache(
      vi
        .fn()
        .mockReturnValueOnce(old.promise)
        .mockReturnValueOnce(fresh.promise),
    )
    cache.subscribe(() => {})
    const staleRead = cache.load()
    cache.invalidate()
    const freshRead = cache.load()
    fresh.resolve(['edited'])
    await freshRead
    old.resolve(['old'])
    await staleRead
    expect(cache.getSnapshot().data).toEqual(['edited'])
  })

  it('removes invalidated data while away and reloads on return', async () => {
    const fetchBooks = vi
      .fn()
      .mockResolvedValueOnce(['deleted'])
      .mockResolvedValueOnce([])
    const cache = createLibraryCache(fetchBooks)
    await cache.load()
    cache.invalidate()
    expect(cache.getSnapshot().data).toBeUndefined()
    expect(fetchBooks).toHaveBeenCalledTimes(1)
    await cache.load()
    expect(cache.getSnapshot().data).toEqual([])
  })

  it('keeps the shown list while a refresh brings the new one', async () => {
    let resolveNext: (value: string[]) => void = () => {}
    const fetchBooks = vi
      .fn()
      .mockResolvedValueOnce(['old'])
      .mockImplementationOnce(
        () => new Promise<string[]>((resolve) => (resolveNext = resolve)),
      )
    const cache = createLibraryCache(fetchBooks)
    await cache.load()
    const refreshed = cache.refresh()
    expect(cache.getSnapshot()).toMatchObject({ data: ['old'], loading: true })
    resolveNext(['old', 'new'])
    await refreshed
    expect(cache.getSnapshot()).toMatchObject({
      data: ['old', 'new'],
      loading: false,
    })
  })

  it('preserves the last list on refresh failure and supports retry', async () => {
    const cache = createLibraryCache(
      vi
        .fn()
        .mockResolvedValueOnce(['saved'])
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValueOnce([]),
    )
    await cache.load()
    await cache.load()
    expect(cache.getSnapshot()).toMatchObject({
      data: ['saved'],
      loading: false,
      error: expect.any(String),
    })
    await cache.load()
    expect(cache.getSnapshot()).toEqual({ data: [], loading: false })
  })

  it('isolates session instances including pending requests', async () => {
    const old = deferred<string[]>()
    const first = createLibraryCache(() => old.promise)
    const second = createLibraryCache(async () => ['another user'])
    const pending = first.load()
    await second.load()
    old.resolve(['private'])
    await pending
    expect(second.getSnapshot().data).toEqual(['another user'])
  })
})
