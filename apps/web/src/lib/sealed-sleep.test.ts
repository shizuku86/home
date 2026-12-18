import { describe, expect, it } from 'vitest'

import { createSealedSleep } from './sealed-sleep'
import { SleepTampered } from './sleep-records/sleep-tampered'
import type { SleepStore, SleepView } from './sleep-records/sleep-types'

// The sleep records' rules over an in-memory store with the encrypted
// store's versioning: each write names the version it replaces.

class Conflict extends Error {
  status = 409
}

function memoryStore() {
  const items = new Map<
    string,
    { kind: number; version: bigint; state: number; json: string }
  >()
  let problems = {
    missing: [] as string[],
    mismatched: [] as string[],
    unlisted: [] as string[],
  }
  /** Runs before the next write, as another tab writing first. */
  let before: (() => void) | undefined
  const store: SleepStore = {
    readAudience: async () => ({
      items: [...items.entries()].map(([id, item]) => ({ id, ...item })),
      problems,
    }),
    writeItems: async (_audience, list) => {
      const first = before
      before = undefined
      first?.()
      for (const w of list) {
        const current = items.get(w.id as string)
        if ((current?.version ?? 0n) !== (w.expectedVersion ?? 0n))
          throw new Conflict('changed')
        if (current?.state === 2) throw new Conflict('deleted')
      }
      for (const w of list)
        items.set(w.id as string, {
          kind: w.kind,
          version: (items.get(w.id as string)?.version ?? 0n) + 1n,
          state: w.json === undefined ? 2 : 1,
          json: w.json ?? '',
        })
      return list.map((w) => w.id as string)
    },
  }
  return {
    store,
    items,
    tamper: (next: typeof problems) => {
      problems = next
    },
    beforeNextWrite: (run: () => void) => {
      before = run
    },
  }
}

function sleepOver(memory = memoryStore(), prefix = 'r') {
  let clock = Date.parse('2026-12-01T00:00:00Z')
  let ids = 0
  const sleep = createSealedSleep({
    store: memory.store,
    audienceId: 'a',
    now: () => clock,
    newId: () => `${prefix}${++ids}`,
  })
  const send = async (method: string, path: string, body?: unknown) =>
    sleep.request(method, path, body)
  return {
    memory,
    sleep,
    send,
    tick: (ms = 1000) => {
      clock += ms
    },
  }
}

const views = (json: unknown) => json as SleepView[]

describe('sealed sleep records', () => {
  it('records, lists newest first, edits and removes as the API does', async () => {
    const { send, tick } = sleepOver()
    const night = await send('POST', '', {
      sleptAt: '2026-12-01T23:00:00+09:00',
      wokeAt: '2026-12-02T07:00:00+09:00',
    })
    expect(night).toMatchObject({
      status: 201,
      json: {
        id: 'r1',
        sleptAt: '2026-12-01T14:00:00.000Z',
        wokeAt: '2026-12-01T22:00:00.000Z',
      },
    })
    tick()
    await send('POST', '', { sleptAt: '2026-12-02T23:00:00+09:00' })
    const listed = views((await send('GET', '?limit=50&offset=0')).json)
    expect(listed.map((r) => r.id)).toEqual(['r2', 'r1'])
    expect(views((await send('GET', '?limit=1&offset=1')).json)).toHaveLength(1)

    const seen = listed[1]
    tick()
    const edited = await send('PATCH', '/r1', {
      sleptAt: '2026-12-01T23:30:00+09:00',
      wokeAt: '2026-12-02T07:00:00+09:00',
      expectedUpdatedAt: seen.updatedAt,
    })
    expect(edited.status).toBe(200)
    // From the older view: refused, as the API does.
    expect(
      (
        await send('PATCH', '/r1', {
          sleptAt: null,
          wokeAt: '2026-12-02T07:00:00+09:00',
          expectedUpdatedAt: seen.updatedAt,
        })
      ).status,
    ).toBe(409)
    expect(
      (
        await send(
          'DELETE',
          `/r1?expectedUpdatedAt=${encodeURIComponent(seen.updatedAt)}`,
        )
      ).status,
    ).toBe(409)
    expect((await send('DELETE', '/r1')).status).toBe(204)
    expect((await send('GET', '/r1')).status).toBe(404)
  })

  it('refuses what the API refuses', async () => {
    const { send } = sleepOver()
    for (const body of [
      {},
      { sleptAt: null, wokeAt: null },
      { sleptAt: '2026-12-01T23:00', wokeAt: null },
      {
        sleptAt: '2026-12-02T07:00:00Z',
        wokeAt: '2026-12-01T23:00:00Z',
      },
      { sleptAt: '2026-02-30T00:00:00Z' },
    ])
      expect((await send('POST', '', body)).status).toBe(400)
    // Sleep looks at the body first, even for the list.
    expect((await send('GET', '', [1])).status).toBe(400)
    await send('POST', '', { sleptAt: '2026-12-01T23:00:00Z' })
    // PATCH needs both times.
    expect(
      (await send('PATCH', '/r1', { sleptAt: '2026-12-01T22:00:00Z' })).status,
    ).toBe(400)
    expect((await send('GET', '?limit=101')).status).toBe(400)
  })

  it('おはよう ends the open night, or records the waking time alone', async () => {
    const { send, tick } = sleepOver()
    await send('POST', '', { sleptAt: '2026-12-01T14:00:00Z' })
    tick()
    const ended = await send('POST', '/wake', {
      wokeAt: '2026-12-01T22:00:00Z',
    })
    expect(ended).toMatchObject({
      status: 200,
      json: { kind: 'completed', record: { id: 'r1' } },
    })
    // No open night any more: recorded alone.
    tick()
    const alone = await send('POST', '/wake', {
      wokeAt: '2026-12-02T22:00:00Z',
    })
    expect(alone).toMatchObject({
      status: 201,
      json: { kind: 'created', record: { sleptAt: null } },
    })
    // A night more than a day before is not ended.
    await send('POST', '', { sleptAt: '2026-12-05T14:00:00Z' })
    expect(
      (await send('POST', '/wake', { wokeAt: '2026-12-06T15:00:00Z' })).json,
    ).toMatchObject({ kind: 'created' })
  })

  it('keeps whether a sleep was a nap, and leaves it as it was unless sent', async () => {
    const { send, tick, memory } = sleepOver()
    const created = await send('POST', '', {
      sleptAt: '2026-12-01T04:00:00Z',
      wokeAt: '2026-12-01T04:40:00Z',
      nap: true,
    })
    expect(created).toMatchObject({ status: 201, json: { nap: true } })
    // A night records as not a nap, and the field is not stored for it.
    const night = await send('POST', '', { sleptAt: '2026-12-01T14:00:00Z' })
    expect(night.json).toMatchObject({ nap: false })
    expect(memory.items.get('r2')?.json).not.toContain('nap')

    tick()
    const moved = await send('PATCH', '/r1', {
      sleptAt: '2026-12-01T04:10:00Z',
      wokeAt: '2026-12-01T04:40:00Z',
    })
    expect(moved.json).toMatchObject({ nap: true })
    tick()
    const unmarked = await send('PATCH', '/r1', {
      sleptAt: '2026-12-01T04:10:00Z',
      wokeAt: '2026-12-01T04:40:00Z',
      nap: false,
    })
    expect(unmarked.json).toMatchObject({ nap: false })
    expect(memory.items.get('r1')?.json).not.toContain('nap')
    // おはよう ends a nap still going as a nap.
    tick()
    await send('PATCH', '/r2', {
      sleptAt: '2026-12-01T14:00:00Z',
      wokeAt: null,
      nap: true,
    })
    expect(
      (await send('POST', '/wake', { wokeAt: '2026-12-01T15:00:00Z' })).json,
    ).toMatchObject({ kind: 'completed', record: { nap: true } })

    for (const nap of ['yes', 1, null])
      expect(
        (await send('POST', '', { sleptAt: '2026-12-01T16:00:00Z', nap }))
          .status,
      ).toBe(400)
  })

  it('おはよう does not end a night something was recorded after', async () => {
    const { send, tick } = sleepOver()
    await send('POST', '', { sleptAt: '2026-12-01T14:00:00Z' })
    tick()
    await send('POST', '', { wokeAt: '2026-12-01T20:00:00Z' })
    expect(
      (await send('POST', '/wake', { wokeAt: '2026-12-01T22:00:00Z' })).json,
    ).toMatchObject({ kind: 'created' })
  })

  it('merges a waking time recorded alone into the night before it', async () => {
    const { send, tick } = sleepOver()
    await send('POST', '', { sleptAt: '2026-12-01T14:00:00Z' })
    tick()
    await send('POST', '', { wokeAt: '2026-12-01T22:00:00Z' })
    const merged = await send('POST', '/merge', {
      nightId: 'r1',
      wakeId: 'r2',
    })
    expect(merged).toMatchObject({
      status: 200,
      json: { id: 'r1', wokeAt: '2026-12-01T22:00:00.000Z' },
    })
    expect((await send('GET', '/r2')).status).toBe(404)
    expect(
      (await send('POST', '/merge', { nightId: 'r1', wakeId: 'r1' })).status,
    ).toBe(404)
    // Not one night: refused.
    await send('POST', '', { sleptAt: '2026-12-03T14:00:00Z' })
    await send('POST', '', { wokeAt: '2026-12-05T22:00:00Z' })
    expect(
      (await send('POST', '/merge', { nightId: 'r3', wakeId: 'r4' })).status,
    ).toBe(400)
  })

  it('plans again on a conflict with another tab', async () => {
    const { send, memory, tick } = sleepOver()
    await send('POST', '', { sleptAt: '2026-12-01T14:00:00Z' })
    tick()
    // Another tab ends the night first: this おはよう records alone.
    memory.beforeNextWrite(() => {
      const item = memory.items.get('r1')!
      const record = JSON.parse(item.json)
      record.wokeAt = '2026-12-01T21:00:00.000Z'
      record.updatedAt += 1
      memory.items.set('r1', {
        ...item,
        version: item.version + 1n,
        json: JSON.stringify(record),
      })
    })
    const pressed = await send('POST', '/wake', {
      wokeAt: '2026-12-01T22:00:00Z',
    })
    expect(pressed.json).toMatchObject({ kind: 'created' })
    expect(views((await send('GET', '')).json)).toHaveLength(2)
  })

  it('refuses records that do not match their signed index', async () => {
    const { send, memory } = sleepOver()
    memory.tamper({ missing: ['x'], mismatched: [], unlisted: [] })
    await expect(send('GET', '')).rejects.toBeInstanceOf(SleepTampered)
  })
})

describe('changes made in another tab', () => {
  it('おはよう sees a record another tab added since the last read', async () => {
    const memory = memoryStore()
    const here = sleepOver(memory)
    await here.send('POST', '', { sleptAt: '2026-12-01T14:00:00Z' })
    expect(views((await here.send('GET', '')).json)).toHaveLength(1)
    // Another tab records a waking time alone after the night began.
    const there = sleepOver(memory, 'other')
    await there.send('POST', '', { wokeAt: '2026-12-01T20:00:00Z' })
    // As the API: the night is not ended; the time is recorded alone.
    expect(
      (await here.send('POST', '/wake', { wokeAt: '2026-12-01T22:00:00Z' }))
        .json,
    ).toMatchObject({ kind: 'created' })
    expect(views((await here.send('GET', '')).json)).toHaveLength(3)
  })
})
