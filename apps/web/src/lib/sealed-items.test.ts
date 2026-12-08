import { describe, expect, it } from 'vitest'

import { itemFieldsOf } from './items/item-fields'
import { ITEM_KIND } from './items/item-types'
import type { ItemsStore } from './items/item-types'
import { createSealedItems } from './sealed-items'

function memory() {
  const rows = new Map<
    string,
    { kind: number; version: bigint; state: number; json: string }
  >()
  let writes = 0
  let conflicts = 0
  const store: ItemsStore = {
    readAudience: async () => ({
      items: [...rows].map(([id, r]) => ({ id, ...r })),
      problems: { missing: [], mismatched: [], unlisted: [] },
    }),
    writeItems: async (_audience, changes) => {
      if (conflicts > 0) {
        conflicts--
        throw Object.assign(new Error('conflict'), { status: 409 })
      }
      for (const c of changes) {
        const id = c.id ?? 'new'
        const old = rows.get(id)
        if ((old?.version ?? 0n) !== (c.expectedVersion ?? 0n))
          throw Object.assign(new Error('conflict'), { status: 409 })
        writes++
        rows.set(id, {
          kind: c.kind,
          version: (old?.version ?? 0n) + 1n,
          state: c.json === undefined ? 2 : 1,
          json: c.json ?? '',
        })
      }
      return changes.map((c) => c.id ?? 'new')
    },
  }
  return {
    store,
    rows,
    writes: () => writes,
    conflictNext: () => {
      conflicts = 1
    },
  }
}

describe('the encrypted items', () => {
  it('takes the fields as the API does', () => {
    expect(itemFieldsOf({ name: '  x  ' }, false)).toMatchObject({
      name: 'x',
      status: 'active',
      reminderLeadDays: 0,
    })
    for (const body of [
      {},
      { name: '' },
      { name: 'x', extra: 1 },
      { name: 'x', startedAt: '2026-12-01' },
      { name: 'x', startedAt: '2026-02-30T00:00:00Z' },
      { name: 'x', lifetimeDays: 0 },
      { name: 'x', status: 'lost' },
      { name: 'x', category: '' },
    ])
      expect(itemFieldsOf(body, false), JSON.stringify(body)).toBeUndefined()
    expect(itemFieldsOf({ category: null }, true)).toEqual({ category: null })
  })

  it('writes again after another tab wrote first', async () => {
    const m = memory()
    const items = createSealedItems({
      store: m.store,
      audienceId: 'a',
      newId: () => 'n1',
    })
    m.conflictNext()
    expect(await items.request('POST', '', { name: '電池' })).toMatchObject({
      status: 201,
      json: { id: 'n1', name: '電池' },
    })
    expect(m.rows.get('n1')).toMatchObject({ kind: ITEM_KIND, state: 1 })
    expect(await items.request('GET', '/n1')).toMatchObject({ status: 200 })
    expect(await items.request('GET', '/nope')).toMatchObject({ status: 404 })
    expect(await items.request('GET', '?limit=0')).toMatchObject({
      status: 400,
    })
    // As the API: the list is read before the body is looked at.
    expect(await items.request('GET', '', [1])).toMatchObject({ status: 200 })
    expect(await items.request('POST', '', [1])).toMatchObject({ status: 400 })
  })
})
