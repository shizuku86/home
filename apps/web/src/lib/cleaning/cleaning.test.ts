import { describe, expect, it } from 'vitest'

import { moved } from '../day-checks/moved'
import { memoryStore } from '../sealed-records/memory-store.testing'
import { choresOf, defaultChores } from './cleaning-chores'
import { CleaningTampered } from './cleaning-errors'
import { RecordRefused } from '#/lib/sealed-records/record-refused'
import type { CLEANING_DAY_KIND, CLEANING_KIND } from './cleaning-types'
import { createSealedCleaning } from './sealed-cleaning'

function cleaningOver(
  memory = memoryStore<typeof CLEANING_KIND | typeof CLEANING_DAY_KIND>(),
) {
  let clock = Date.parse('2026-12-21T01:00:00Z')
  let ids = 0
  const cleaning = createSealedCleaning({
    store: memory.store,
    audienceId: 'a',
    now: () => clock,
    newId: () => `d${++ids}`,
  })
  return {
    memory,
    cleaning,
    tick: () => {
      clock += 60_000
    },
  }
}

describe('chores', () => {
  it('keeps chores that can be used, and refuses others', () => {
    expect(choresOf(defaultChores)).toEqual(defaultChores)
    const chore = { id: 'a', label: ' ゴミを出す ' }
    expect(choresOf([chore])).toEqual([{ id: 'a', label: 'ゴミを出す' }])
    for (const bad of [
      [],
      'chores',
      [{ ...chore, label: ' ' }],
      [{ ...chore, label: 'あ'.repeat(41) }],
      [{ ...chore, id: 'a b' }],
      [chore, chore],
      Array.from({ length: 31 }, (_, i) => ({ ...chore, id: `c${i}` })),
    ])
      expect(choresOf(bad)).toBeUndefined()
  })

  it('moves a row up and down', () => {
    expect(moved(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c'])
    expect(moved(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b'])
  })
})

describe('sealed cleaning', () => {
  it('has the default chores until others are saved', async () => {
    const { cleaning } = cleaningOver()
    expect(await cleaning.chores()).toEqual(defaultChores)
    const mine = [{ id: 'trash', label: 'ゴミを出す' }]
    await cleaning.saveChores(mine)
    expect(await cleaning.chores()).toEqual(mine)
    await expect(cleaning.saveChores([])).rejects.toBeInstanceOf(RecordRefused)
    expect(await cleaning.chores()).toEqual(mine)
  })

  it('keeps one day of checks a day, and takes a check back', async () => {
    const { cleaning, tick } = cleaningOver()
    await cleaning.mark({ day: '2026-12-20', choreId: 'vacuum', done: true })
    tick()
    await cleaning.mark({ day: '2026-12-20', choreId: 'wash', done: true })
    await cleaning.mark({ day: '2026-12-21', choreId: 'air', done: true })
    let days = await cleaning.days()
    expect(days.map((d) => d.day)).toEqual(['2026-12-21', '2026-12-20'])
    expect(days[1].done).toEqual({
      vacuum: '2026-12-21T01:00:00.000Z',
      wash: '2026-12-21T01:01:00.000Z',
    })
    await cleaning.mark({ day: '2026-12-20', choreId: 'vacuum', done: false })
    days = await cleaning.days()
    expect(Object.keys(days[1].done)).toEqual(['wash'])
    await expect(
      cleaning.mark({ day: '2026-02-30', choreId: 'air', done: true }),
    ).rejects.toBeInstanceOf(RecordRefused)
  })

  it('keeps the checks of two pages on the same day', async () => {
    const memory = memoryStore<
      typeof CLEANING_KIND | typeof CLEANING_DAY_KIND
    >()
    const first = cleaningOver(memory).cleaning
    const second = cleaningOver(memory).cleaning
    await first.mark({ day: '2026-12-21', choreId: 'a', done: true })
    await second.mark({ day: '2026-12-21', choreId: 'b', done: true })
    const days = await first.days()
    expect(days).toHaveLength(1)
    expect(Object.keys(days[0].done).sort()).toEqual(['a', 'b'])
  })

  it('uses nothing the server altered', async () => {
    const { cleaning, memory } = cleaningOver()
    await cleaning.mark({ day: '2026-12-21', choreId: 'a', done: true })
    memory.tamper({ missing: ['x'], mismatched: [], unlisted: [] })
    await expect(cleaning.days()).rejects.toBeInstanceOf(CleaningTampered)
  })
})
