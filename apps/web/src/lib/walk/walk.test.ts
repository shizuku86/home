import { describe, expect, it } from 'vitest'

import { memoryStore } from '../sealed-records/memory-store.testing'
import { WalkTampered, createSealedWalks } from './sealed-walks'
import type { WALK_KIND } from './walk-types'
import { isOut, minutesOf, walkPeriod } from './walks'

const minutes = (n: number) => n * 60_000
const noon = new Date(2026, 11, 29, 12).getTime()

function walksOver(memory = memoryStore<typeof WALK_KIND>(), name = 'w') {
  let clock = noon
  let ids = 0
  const walks = createSealedWalks({
    store: memory.store,
    audienceId: 'a',
    now: () => clock,
    newId: () => `${name}${++ids}`,
  })
  return { memory, walks, pass: (n: number) => (clock += minutes(n)) }
}

describe('sealed walks', () => {
  it('sets out, comes back, and lists the latest first', async () => {
    const { walks, pass } = walksOver()
    const first = await walks.start()
    expect(first.endedAt).toBeNull()
    pass(45)
    const back = await walks.end(first.id)
    expect(minutesOf(back)).toBe(45)
    // Back already: the time said first stays.
    pass(5)
    expect(await walks.end(first.id)).toEqual(back)
    const second = await walks.start()
    expect((await walks.list()).map((w) => w.id)).toEqual([second.id, first.id])
  })

  it('is one walk, set out on two devices', async () => {
    const memory = memoryStore<typeof WALK_KIND>()
    const here = walksOver(memory, 'here')
    const there = walksOver(memory, 'there')
    const out = await here.walks.start()
    expect((await there.walks.start()).id).toBe(out.id)
    expect(await here.walks.list()).toHaveLength(1)
  })

  it('a walk forgotten does not stop the next, and is corrected', async () => {
    const { walks, pass } = walksOver()
    const forgotten = await walks.start()
    pass(13 * 60)
    expect(isOut(forgotten, noon + minutes(13 * 60))).toBe(false)
    const next = await walks.start()
    expect(next.id).not.toBe(forgotten.id)
    const fixed = await walks.save(
      { startedAt: noon, endedAt: noon + minutes(30) },
      forgotten,
    )
    expect(minutesOf(fixed)).toBe(30)
    await expect(
      walks.save({ startedAt: noon, endedAt: null }, forgotten),
    ).rejects.toThrow('別の画面で')
    await expect(walks.remove(forgotten)).rejects.toThrow('別の画面で')
    await walks.remove(fixed)
    expect((await walks.list()).map((w) => w.id)).toEqual([next.id])
    await expect(walks.end(fixed.id)).rejects.toThrow('見つかりません')
  })

  it('does not make a second one being walked by correcting an old one', async () => {
    const { walks, pass } = walksOver()
    const forgotten = await walks.start()
    pass(13 * 60)
    const out = await walks.start()
    pass(60)
    const startedAt = noon + minutes(12 * 60)
    await expect(
      walks.save({ startedAt, endedAt: null }, forgotten),
    ).rejects.toThrow('ほかに散歩中')
    // The one being walked is corrected all the same.
    await walks.save({ startedAt, endedAt: null }, out)
    const endedAt = startedAt + minutes(20)
    await walks.save({ startedAt, endedAt }, forgotten)
  })

  it('refuses times that cannot be', async () => {
    const { walks } = walksOver()
    const save = (startedAt: number, endedAt: number | null) =>
      walks.save({ startedAt, endedAt })
    await expect(save(noon + 1, null)).rejects.toThrow('まだ来ていない')
    await expect(save(noon - 5, noon + 5)).rejects.toThrow('まだ来ていない')
    await expect(save(noon - 5, noon - 5)).rejects.toThrow('出発より後')
    await expect(save(noon - minutes(721), noon)).rejects.toThrow('12時間')
    expect(await walks.list()).toEqual([])
  })

  it('refuses records that do not match their signed index', async () => {
    const { walks, memory } = walksOver()
    memory.tamper({ missing: ['x'], mismatched: [], unlisted: [] })
    await expect(walks.list()).rejects.toBeInstanceOf(WalkTampered)
  })
})

describe('walkPeriod', () => {
  it('adds up the days, each beginning at the hour set', () => {
    const walk = (day: number, hour: number, length: number | null) => {
      const startedAt = new Date(2026, 11, day, hour).getTime()
      return {
        id: `${day}-${hour}`,
        startedAt,
        endedAt: length === null ? null : startedAt + minutes(length),
        updatedAt: 0,
      }
    }
    const walks = [
      walk(29, 2, 20), // still the 28th
      walk(28, 10, 30),
      walk(23, 4, 60), // the 22nd: too early
      walk(23, 9, null),
    ]
    expect(walkPeriod(walks, 7, '2026-12-29', 5)).toEqual({
      count: 3,
      days: 2,
      minutes: 50,
    })
  })
})
