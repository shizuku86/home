import { describe, expect, it } from 'vitest'

import { defaultNightSettings, withDay } from './night-settings'
import {
  createSealedNightSettings,
  NIGHT_SETTINGS_KIND,
} from './sealed-night-settings'
import type { SealedNightSettingsDeps } from './sealed-night-settings'

function memory() {
  const rows = new Map<
    string,
    { kind: number; version: bigint; state: number; json: string }
  >()
  const store: SealedNightSettingsDeps['store'] = {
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

const mine = {
  ...defaultNightSettings,
  days: withDay(defaultNightSettings.days, 0, { bed: '23:30', wake: '06:30' }),
}

describe('the encrypted night settings', () => {
  it('has none until saved, then keeps one item beside the sleep records', async () => {
    const m = memory()
    // A sleep record in the same audience is not read.
    m.rows.set('r', { kind: 6, version: 1n, state: 1, json: '{}' })
    const settings = createSealedNightSettings({
      store: m.store,
      audienceId: 'a',
      now: () => 5,
      newId: () => 'n1',
    })
    expect(await settings.get()).toBeUndefined()
    await settings.put(mine)
    expect(m.rows.get('n1')).toMatchObject({
      kind: NIGHT_SETTINGS_KIND,
      state: 1,
    })
    expect(JSON.parse(m.rows.get('n1')!.json)).toEqual({
      schema: 1,
      ...mine,
      updatedAt: 5,
    })
    expect(await settings.get()).toEqual(mine)
    await settings.put(defaultNightSettings)
    expect(m.rows.get('n1')).toMatchObject({ version: 2n })
    expect(await settings.get()).toEqual(defaultNightSettings)
  })

  it('refuses settings the app cannot use, and stored ones it cannot read', async () => {
    const m = memory()
    const settings = createSealedNightSettings({
      store: m.store,
      audienceId: 'a',
    })
    await expect(settings.put({ ...mine, waitMinutes: 0 })).rejects.toThrow()
    expect(m.rows.size).toBe(0)
    m.rows.set('bad', {
      kind: NIGHT_SETTINGS_KIND,
      version: 1n,
      state: 1,
      json: JSON.stringify({ schema: 1, ...mine, phrase: '', updatedAt: 1 }),
    })
    await expect(settings.get()).rejects.toThrow('not readable')
  })
})
