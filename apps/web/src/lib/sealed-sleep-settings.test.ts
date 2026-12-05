import { describe, expect, it } from 'vitest'

import {
  createSealedSleepSettings,
  SLEEP_SETTINGS_KIND,
} from './sealed-sleep-settings'
import type { SettingsStore } from './sealed-sleep-settings'

function memory() {
  const rows = new Map<
    string,
    { kind: number; version: bigint; state: number; json: string }
  >()
  const store: SettingsStore = {
    readAudience: async () => ({
      items: [...rows].map(([id, r]) => ({ id, ...r })),
      problems: { missing: [], mismatched: [], unlisted: [] },
    }),
    writeItems: async (_audience, writes) => {
      for (const w of writes) {
        const id = w.id ?? 'x'
        const old = rows.get(id)
        if ((old?.version ?? 0n) !== (w.expectedVersion ?? 0n))
          throw Object.assign(new Error('conflict'), { status: 409 })
        rows.set(id, {
          kind: w.kind,
          version: (old?.version ?? 0n) + 1n,
          state: w.json === undefined ? 2 : 1,
          json: w.json ?? '',
        })
      }
      return writes.map((w) => w.id ?? 'x')
    },
  }
  return { store, rows }
}

function settings(m: ReturnType<typeof memory>, legacy: unknown) {
  const calls = { read: 0, forget: 0 }
  let ids = 0
  const engine = createSealedSleepSettings({
    store: m.store,
    audienceId: 'a',
    legacy: {
      read: async () => {
        calls.read++
        return legacy
      },
      forget: async () => {
        calls.forget++
      },
    },
    now: () => 1000 + ids,
    newId: () => `s${++ids}`,
  })
  return { engine, calls }
}

const mine = { dayStartHour: 4, prompt: false, bedtimeLock: true }

describe('the encrypted sleep settings', () => {
  it('copies the server settings once, then deletes them there', async () => {
    const m = memory()
    const { engine, calls } = settings(m, mine)
    expect(await engine.request('GET')).toEqual({ status: 200, json: mine })
    expect(calls).toEqual({ read: 1, forget: 1 })
    expect(m.rows.get('s1')).toMatchObject({
      kind: SLEEP_SETTINGS_KIND,
      state: 1,
    })
    expect(m.rows.get('s1')?.json).not.toContain('"user')
    // Read again: from the item, the server is not asked.
    expect(await engine.request('GET')).toEqual({ status: 200, json: mine })
    expect(calls).toEqual({ read: 1, forget: 1 })
  })

  it('saves as the API does, and keeps one item', async () => {
    const m = memory()
    // Two tabs each copied the settings.
    for (const [id, at, hour] of [
      ['t1', 5, 3],
      ['t2', 9, 6],
    ] as const)
      m.rows.set(id, {
        kind: SLEEP_SETTINGS_KIND,
        version: 1n,
        state: 1,
        json: JSON.stringify({
          schema: 1,
          dayStartHour: hour,
          prompt: true,
          bedtimeLock: false,
          updatedAt: at,
        }),
      })
    const { engine, calls } = settings(m, null)
    expect(
      ((await engine.request('GET')).json as { dayStartHour: number })
        .dayStartHour,
    ).toBe(6)
    expect(await engine.request('PUT', { ...mine, extra: 1 })).toEqual({
      status: 200,
      json: mine,
    })
    expect(m.rows.get('t2')).toMatchObject({ state: 1, version: 2n })
    expect(m.rows.get('t1')).toMatchObject({ state: 2 })
    expect(calls.read).toBe(0)
    for (const body of [
      {},
      { ...mine, dayStartHour: 24 },
      { ...mine, dayStartHour: 1.5 },
      { ...mine, prompt: 'yes' },
      { dayStartHour: 5, prompt: true },
    ])
      expect((await engine.request('PUT', body)).status).toBe(400)
  })
})
