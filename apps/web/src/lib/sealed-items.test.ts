import { describe, expect, it } from 'vitest'

import { itemFieldsOf } from './items/item-fields'
import { ITEM_KIND } from './items/item-types'
import type { ItemsStore } from './items/item-types'
import { createSealedItems } from './sealed-items'
import { RecordRefused } from './sealed-records/record-refused'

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
    expect(await items.create({ name: '電池' })).toMatchObject({
      id: 'n1',
      name: '電池',
    })
    expect(m.rows.get('n1')).toMatchObject({ kind: ITEM_KIND, state: 1 })
    await expect(items.create({ name: '' })).rejects.toThrow(RecordRefused)
    await expect(items.update('nope', { name: 'x' })).rejects.toThrow(
      '対象が見つからない',
    )
  })

  it('lists by status or due, acknowledges and deletes', async () => {
    let at = Date.parse('2026-12-10T00:00:00Z')
    let ids = 0
    const items = createSealedItems({
      store: memory().store,
      audienceId: 'a',
      now: () => at,
      newId: () => `i${++ids}`,
    })
    const page = { limit: 50, offset: 0 }
    await items.create({
      name: '歯ブラシ',
      startedAt: '2026-11-01T00:00:00Z',
      lifetimeDays: 30,
    })
    await items.create({ name: '洗剤' })
    await items.update('i2', { status: 'consumed' })
    const names = async (filter: object) =>
      (await items.list(filter, page)).map((i) => i.name)
    expect(await names({})).toEqual(['歯ブラシ', '洗剤'])
    expect(await names({ status: 'consumed' })).toEqual(['洗剤'])
    expect(await names({ due: true })).toEqual(['歯ブラシ'])
    // Only one due can be acknowledged.
    await expect(items.acknowledge('i2')).rejects.toThrow(RecordRefused)
    at += 1000
    expect((await items.acknowledge('i1')).notifiedAt).not.toBeNull()
    expect(await names({ due: true })).toEqual([])
    await items.remove('i1')
    expect(await names({})).toEqual(['洗剤'])
    await expect(items.remove('i1')).rejects.toThrow(RecordRefused)
  })
})
