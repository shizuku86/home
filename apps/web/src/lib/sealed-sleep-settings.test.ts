import { describe, expect, it } from 'vitest'

import {
  createSealedSleepSettings,
  defaultSleepSettings,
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

function settings(m: ReturnType<typeof memory>) {
  let ids = 0
  return createSealedSleepSettings({
    store: m.store,
    audienceId: 'a',
    now: () => 1000 + ids,
    newId: () => `s${++ids}`,
  })
}

const mine = { dayStartHour: 4, prompt: false, bedtimeLock: true }

describe('the encrypted sleep settings', () => {
  it('gives the defaults until the settings are saved', async () => {
    const m = memory()
    const engine = settings(m)
    expect(await engine.request('GET')).toEqual({
      status: 200,
      json: defaultSleepSettings,
    })
    expect(m.rows.size).toBe(0)
    await engine.request('PUT', mine)
    expect(m.rows.get('s1')).toMatchObject({
      kind: SLEEP_SETTINGS_KIND,
      state: 1,
    })
    expect(await engine.request('GET')).toEqual({ status: 200, json: mine })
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
    const engine = settings(m)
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
