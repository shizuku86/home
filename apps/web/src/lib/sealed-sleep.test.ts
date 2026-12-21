import { describe, expect, it } from 'vitest'

import { memoryStore } from './sealed-records/memory-store.testing'
import { createSealedSleep } from './sealed-sleep'
import { SleepTampered } from './sleep-records/sleep-tampered'
import { RecordRefused } from './sealed-records/record-refused'
import type { SLEEP_KIND } from './sleep-records/sleep-types'

// The sleep records' rules over an in-memory store with the encrypted
// store's versioning: each write names the version it replaces.

function sleepOver(memory = memoryStore<typeof SLEEP_KIND>(), prefix = 'r') {
  let clock = Date.parse('2026-12-01T00:00:00Z')
  let ids = 0
  const sleep = createSealedSleep({
    store: memory.store,
    audienceId: 'a',
    now: () => clock,
    newId: () => `${prefix}${++ids}`,
  })
  return {
    memory,
    sleep,
    tick: (ms = 1000) => {
      clock += ms
    },
  }
}

const all = { limit: 50, offset: 0 }

describe('sealed sleep records', () => {
  it('records, lists newest first, edits and removes', async () => {
    const { sleep, tick } = sleepOver()
    const night = await sleep.create({
      sleptAt: '2026-12-01T23:00:00+09:00',
      wokeAt: '2026-12-02T07:00:00+09:00',
    })
    expect(night).toMatchObject({
      id: 'r1',
      sleptAt: '2026-12-01T14:00:00.000Z',
      wokeAt: '2026-12-01T22:00:00.000Z',
    })
    tick()
    await sleep.create({ sleptAt: '2026-12-02T23:00:00+09:00' })
    const listed = await sleep.list(all)
    expect(listed.map((r) => r.id)).toEqual(['r2', 'r1'])
    expect(await sleep.list({ limit: 1, offset: 1 })).toHaveLength(1)

    const seen = listed[1]
    tick()
    await sleep.update('r1', {
      sleptAt: '2026-12-01T23:30:00+09:00',
      wokeAt: '2026-12-02T07:00:00+09:00',
      expectedUpdatedAt: seen.updatedAt,
    })
    // From the older view: refused.
    await expect(
      sleep.update('r1', {
        sleptAt: null,
        wokeAt: '2026-12-02T07:00:00+09:00',
        expectedUpdatedAt: seen.updatedAt,
      }),
    ).rejects.toThrow('別の画面で記録が変わりました')
    await expect(sleep.remove('r1', seen.updatedAt)).rejects.toThrow(
      '別の画面で記録が変わりました',
    )
    await sleep.remove('r1')
    expect((await sleep.list(all)).map((r) => r.id)).toEqual(['r2'])
    await expect(sleep.remove('r1')).rejects.toThrow('記録が見つかりません')
  })

  it('refuses times that are not valid', async () => {
    const { sleep } = sleepOver()
    for (const input of [
      {},
      { sleptAt: null, wokeAt: null },
      { sleptAt: '2026-12-01T23:00', wokeAt: null },
      {
        sleptAt: '2026-12-02T07:00:00Z',
        wokeAt: '2026-12-01T23:00:00Z',
      },
      { sleptAt: '2026-02-30T00:00:00Z' },
    ])
      await expect(sleep.create(input)).rejects.toBeInstanceOf(RecordRefused)
    await sleep.create({ sleptAt: '2026-12-01T23:00:00Z' })
    // A change gives both times.
    await expect(
      sleep.update('r1', { sleptAt: '2026-12-01T22:00:00Z' }),
    ).rejects.toBeInstanceOf(RecordRefused)
    await expect(
      sleep.update('r1', {
        sleptAt: '2026-12-01T22:00:00Z',
        wokeAt: null,
        expectedUpdatedAt: 'yesterday',
      }),
    ).rejects.toBeInstanceOf(RecordRefused)
  })

  it('おはよう ends the open night, or records the waking time alone', async () => {
    const { sleep, tick } = sleepOver()
    await sleep.create({ sleptAt: '2026-12-01T14:00:00Z' })
    tick()
    expect(await sleep.wake('2026-12-01T22:00:00Z')).toMatchObject({
      kind: 'completed',
      record: { id: 'r1' },
    })
    // No open night any more: recorded alone.
    tick()
    expect(await sleep.wake('2026-12-02T22:00:00Z')).toMatchObject({
      kind: 'created',
      record: { sleptAt: null },
    })
    // A night more than a day before is not ended.
    await sleep.create({ sleptAt: '2026-12-05T14:00:00Z' })
    expect(await sleep.wake('2026-12-06T15:00:00Z')).toMatchObject({
      kind: 'created',
    })
    await expect(sleep.wake('now')).rejects.toBeInstanceOf(RecordRefused)
  })

  it('keeps whether a sleep was a nap, and leaves it as it was unless sent', async () => {
    const { sleep, tick, memory } = sleepOver()
    expect(
      await sleep.create({
        sleptAt: '2026-12-01T04:00:00Z',
        wokeAt: '2026-12-01T04:40:00Z',
        nap: true,
      }),
    ).toMatchObject({ nap: true })
    // A night records as not a nap, and the field is not stored for it.
    const night = await sleep.create({ sleptAt: '2026-12-01T14:00:00Z' })
    expect(night).toMatchObject({ nap: false })
    expect(memory.items.get('r2')?.json).not.toContain('nap')

    tick()
    const moved = await sleep.update('r1', {
      sleptAt: '2026-12-01T04:10:00Z',
      wokeAt: '2026-12-01T04:40:00Z',
    })
    expect(moved).toMatchObject({ nap: true })
    tick()
    const unmarked = await sleep.update('r1', {
      sleptAt: '2026-12-01T04:10:00Z',
      wokeAt: '2026-12-01T04:40:00Z',
      nap: false,
    })
    expect(unmarked).toMatchObject({ nap: false })
    expect(memory.items.get('r1')?.json).not.toContain('nap')
    // おはよう ends a nap still going as a nap.
    tick()
    await sleep.update('r2', {
      sleptAt: '2026-12-01T14:00:00Z',
      wokeAt: null,
      nap: true,
    })
    expect(await sleep.wake('2026-12-01T15:00:00Z')).toMatchObject({
      kind: 'completed',
      record: { nap: true },
    })

    for (const nap of ['yes', 1, null])
      await expect(
        sleep.create({ sleptAt: '2026-12-01T16:00:00Z', nap }),
      ).rejects.toBeInstanceOf(RecordRefused)
  })

  it('おはよう does not end a night something was recorded after', async () => {
    const { sleep, tick } = sleepOver()
    await sleep.create({ sleptAt: '2026-12-01T14:00:00Z' })
    tick()
    await sleep.create({ wokeAt: '2026-12-01T20:00:00Z' })
    expect(await sleep.wake('2026-12-01T22:00:00Z')).toMatchObject({
      kind: 'created',
    })
  })

  it('merges a waking time recorded alone into the night before it', async () => {
    const { sleep, tick } = sleepOver()
    await sleep.create({ sleptAt: '2026-12-01T14:00:00Z' })
    tick()
    await sleep.create({ wokeAt: '2026-12-01T22:00:00Z' })
    expect(await sleep.merge('r1', 'r2')).toMatchObject({
      id: 'r1',
      wokeAt: '2026-12-01T22:00:00.000Z',
    })
    expect((await sleep.list(all)).map((r) => r.id)).toEqual(['r1'])
    await expect(sleep.merge('r1', 'r1')).rejects.toThrow(
      '記録が見つかりません',
    )
    // Not one night: refused.
    await sleep.create({ sleptAt: '2026-12-03T14:00:00Z' })
    await sleep.create({ wokeAt: '2026-12-05T22:00:00Z' })
    await expect(sleep.merge('r3', 'r4')).rejects.toThrow(
      '一晩にまとめられません',
    )
  })

  it('plans again on a conflict with another tab', async () => {
    const { sleep, memory, tick } = sleepOver()
    await sleep.create({ sleptAt: '2026-12-01T14:00:00Z' })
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
    expect(await sleep.wake('2026-12-01T22:00:00Z')).toMatchObject({
      kind: 'created',
    })
    expect(await sleep.list(all)).toHaveLength(2)
  })

  it('refuses records that do not match their signed index', async () => {
    const { sleep, memory } = sleepOver()
    memory.tamper({ missing: ['x'], mismatched: [], unlisted: [] })
    await expect(sleep.list(all)).rejects.toBeInstanceOf(SleepTampered)
  })
})

describe('changes made in another tab', () => {
  it('おはよう sees a record another tab added since the last read', async () => {
    const memory = memoryStore<typeof SLEEP_KIND>()
    const here = sleepOver(memory).sleep
    await here.create({ sleptAt: '2026-12-01T14:00:00Z' })
    expect(await here.list(all)).toHaveLength(1)
    // Another tab records a waking time alone after the night began.
    const there = sleepOver(memory, 'other').sleep
    await there.create({ wokeAt: '2026-12-01T20:00:00Z' })
    // The night is not ended; the time is recorded alone.
    expect(await here.wake('2026-12-01T22:00:00Z')).toMatchObject({
      kind: 'created',
    })
    expect(await here.list(all)).toHaveLength(3)
  })
})
