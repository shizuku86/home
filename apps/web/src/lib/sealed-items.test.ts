import { describe, expect, it } from 'vitest'

import { createSealedItems, itemFieldsOf, ITEM_KIND } from './sealed-items'
import type { ItemView, ItemsStore } from './sealed-items'
import { moveItems } from './sealed-items-move'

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

const view = (id: string, name: string): ItemView => ({
  id,
  name,
  category: null,
  notes: null,
  startedAt: null,
  lifetimeDays: null,
  expiresAt: null,
  reminderLeadDays: 0,
  status: 'active',
  remindAt: null,
  notifiedAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
})

function deps(m: ReturnType<typeof memory>, plain: ItemView[]) {
  const marked: unknown[] = []
  return {
    marked,
    deps: {
      store: m.store,
      state: async () => ({ sealed: false, audienceId: null, revision: 4 }),
      page: async (offset: number) => plain.slice(offset, offset + 100),
      audience: async () => 'a',
      markSealed: async (move: unknown) => {
        marked.push(move)
        return true
      },
    },
  }
}

describe('the items move', () => {
  it('sends only what differs, and removes what is gone', async () => {
    const m = memory()
    await moveItems(deps(m, [view('1', 'タオル'), view('2', '牛乳')]).deps)
    expect(m.writes()).toBe(2)
    // Run again after the plaintext changed: one new, one gone, one same.
    const run = deps(m, [view('1', 'タオル'), view('3', '卵')])
    expect(await moveItems(run.deps)).toBe('a')
    expect(m.writes()).toBe(4)
    expect(m.rows.get('2')?.state).toBe(2)
    expect(run.marked).toEqual([{ audienceId: 'a', revision: 4 }])
  })

  it('does nothing once the server says the items moved', async () => {
    const m = memory()
    const run = deps(m, [view('1', 'タオル')])
    expect(
      await moveItems({
        ...run.deps,
        state: async () => ({ sealed: true, audienceId: 'b', revision: 9 }),
      }),
    ).toBe('b')
    expect(m.writes()).toBe(0)
    expect(run.marked).toEqual([])
  })
})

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
  })
})
