import { describe, expect, it } from 'vitest'

import { NIGHT_EVENT_KIND } from './night-event'
import { createSealedNightEvents } from './sealed-night-events'
import type { NightEventStore } from './sealed-night-events'

function memory() {
  const rows = new Map<
    string,
    { kind: number; version: bigint; state: number; json: string }
  >()
  let writes = 0
  const store: NightEventStore = {
    readAudience: async () => ({
      items: [...rows].map(([id, r]) => ({ id, ...r })),
      problems: { missing: [], mismatched: [], unlisted: [] },
    }),
    writeItems: async (_audience, items) => {
      writes++
      for (const w of items) {
        const id = w.id ?? 'x'
        if ((rows.get(id)?.version ?? 0n) !== (w.expectedVersion ?? 0n))
          throw Object.assign(new Error('conflict'), { status: 409 })
      }
      for (const w of items)
        rows.set(w.id ?? 'x', {
          kind: w.kind,
          version: 1n,
          state: 1,
          json: w.json ?? '',
        })
      return items.map((w) => w.id ?? 'x')
    },
  }
  return { store, rows, writes: () => writes }
}

const woke = (id: string) => ({
  id,
  event: { kind: 'woke' as const, at: '2026-12-13T07:00:00' },
})

describe('createSealedNightEvents', () => {
  it('writes each event once, as a record with its id', async () => {
    const m = memory()
    const events = createSealedNightEvents({
      store: m.store,
      audienceId: 'a',
      now: () => 5,
    })
    expect(await events.record([woke('e1')], ['e0', 'e2'])).toEqual(['e1'])
    expect(m.rows.get('e1')).toMatchObject({ kind: NIGHT_EVENT_KIND })
    expect(JSON.parse(m.rows.get('e1')!.json)).toEqual({
      schema: 1,
      event: woke('e1').event,
      savedAt: 5,
    })
    // Handed over again: nothing is written twice.
    expect(await events.record([woke('e1')], ['e1'])).toEqual(['e1'])
    expect(await events.record([], ['e0', 'e1'])).toEqual(['e1'])
    expect(m.writes()).toBe(1)
  })

  it('reads again when another window wrote first', async () => {
    const m = memory()
    const events = createSealedNightEvents({ store: m.store, audienceId: 'a' })
    const read = m.store.readAudience
    let first = true
    m.store.readAudience = async (audience) => {
      const content = await read(audience)
      if (first) {
        first = false
        m.rows.set('e1', { kind: 9, version: 1n, state: 1, json: '{}' })
      }
      return content
    }
    expect(await events.record([woke('e1')], ['e1'])).toEqual(['e1'])
  })

  it('reads the marks of the events recorded', async () => {
    const m = memory()
    const events = createSealedNightEvents({ store: m.store, audienceId: 'a' })
    await events.record(
      [
        {
          id: 'e1',
          event: {
            kind: 'unlocked',
            at: '2026-12-13T01:00:00',
            until: '2026-12-13T01:15:00',
          },
        },
        woke('e2'),
      ],
      [],
    )
    // Other kinds and unreadable items are passed over.
    m.rows.set('s1', { kind: 6, version: 1n, state: 1, json: '{}' })
    m.rows.set('e3', { kind: 9, version: 1n, state: 1, json: 'x' })
    expect(await events.marks()).toEqual([
      {
        kind: 'unlock',
        at: new Date('2026-12-13T01:00:00').toISOString(),
        minutes: 15,
      },
    ])
  })

  it('refuses records that do not match their index', async () => {
    const m = memory()
    const events = createSealedNightEvents({ store: m.store, audienceId: 'a' })
    m.store.readAudience = async () => ({
      items: [],
      problems: { missing: ['x'], mismatched: [], unlisted: [] },
    })
    await expect(events.record([woke('e1')], [])).rejects.toThrow()
  })
})
