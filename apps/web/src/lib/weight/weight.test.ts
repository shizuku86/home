import { describe, expect, it } from 'vitest'

import { memoryStore } from '../sealed-records/memory-store.testing'
import { createSealedWeights } from './sealed-weights'
import { WeightTampered } from './weight-errors'
import { RecordRefused } from '#/lib/sealed-records/record-refused'
import { weightPeriod } from './weight-period'
import { WEIGHT_KIND } from './weight-types'
import { dayOf, kgOf, kgText } from './weight-values'

function weightsOver(memory = memoryStore<typeof WEIGHT_KIND>()) {
  let clock = Date.parse('2026-12-01T00:00:00Z')
  let ids = 0
  const weights = createSealedWeights({
    store: memory.store,
    audienceId: 'a',
    now: () => clock,
    newId: () => `w${++ids}`,
  })
  return {
    memory,
    weights,
    tick: () => {
      clock += 1000
    },
  }
}

describe('weight values', () => {
  it('takes real days and kilograms to two decimal places', () => {
    expect(dayOf('2026-12-18')).toBe('2026-12-18')
    expect(dayOf('2026-02-30')).toBeUndefined()
    expect(dayOf('2026-12-18T00:00')).toBeUndefined()
    expect(kgOf('62.44')).toBe(62.44)
    expect(kgOf('62.444')).toBe(62.44)
    expect(kgOf(62.345)).toBe(62.35)
    expect(kgOf(1.005)).toBe(1.01)
    expect(kgText(62.4)).toBe('62.40 kg')
    for (const bad of ['', ' ', 'abc', 0, 0.99, 500.01, Infinity, null])
      expect(kgOf(bad)).toBeUndefined()
  })
})

describe('sealed weights', () => {
  it('keeps one weight a day, the newest day first', async () => {
    const { weights, tick, memory } = weightsOver()
    await weights.record({ day: '2026-12-01', kg: '62.4' })
    tick()
    await weights.record({ day: '2026-12-03', kg: 61.9 })
    tick()
    // The same day again writes over it.
    const again = await weights.record({ day: '2026-12-01', kg: 62.0 })
    expect(again).toMatchObject({ id: 'w1', day: '2026-12-01', kg: 62 })
    expect(await weights.list()).toEqual([
      expect.objectContaining({ day: '2026-12-03', kg: 61.9 }),
      expect.objectContaining({ day: '2026-12-01', kg: 62 }),
    ])
    expect([...memory.items.values()].map((i) => i.kind)).toEqual([
      WEIGHT_KIND,
      WEIGHT_KIND,
    ])
  })

  it('refuses what it cannot keep, and a delete from an older view', async () => {
    const { weights, tick } = weightsOver()
    await expect(weights.record({ day: 'x', kg: 60 })).rejects.toBeInstanceOf(
      RecordRefused,
    )
    await expect(
      weights.record({ day: '2026-12-01', kg: 0 }),
    ).rejects.toBeInstanceOf(RecordRefused)
    const seen = await weights.record({ day: '2026-12-01', kg: 60 })
    tick()
    await weights.record({ day: '2026-12-01', kg: 61 })
    await expect(weights.remove(seen)).rejects.toThrow('別の画面で')
    const [current] = await weights.list()
    await weights.remove(current)
    expect(await weights.list()).toEqual([])
    await expect(weights.remove(current)).rejects.toThrow('見つかりません')
  })

  it('a day another tab recorded since the last read is written over', async () => {
    const memory = memoryStore<typeof WEIGHT_KIND>()
    const here = weightsOver(memory)
    const there = createSealedWeights({
      store: memory.store,
      audienceId: 'a',
      newId: () => 'other',
    })
    await here.weights.list()
    await there.record({ day: '2026-12-05', kg: 70 })
    await here.weights.record({ day: '2026-12-05', kg: 71 })
    expect(await here.weights.list()).toEqual([
      expect.objectContaining({ id: 'other', kg: 71 }),
    ])
  })

  it('refuses records that do not match their signed index', async () => {
    const { weights, memory } = weightsOver()
    memory.tamper({ missing: ['x'], mismatched: [], unlisted: [] })
    await expect(weights.list()).rejects.toBeInstanceOf(WeightTampered)
  })
})

describe('the weight of a period', () => {
  it('has the latest, its change from the first, and the average', () => {
    const record = (day: string, kg: number) => ({
      id: day,
      day,
      kg,
      updatedAt: '',
    })
    const period = weightPeriod(
      [
        record('2026-11-01', 70),
        record('2026-12-18', 61.9),
        record('2026-12-01', 62.4),
        record('2026-12-10', 62.0),
      ],
      30,
      '2026-12-18',
    )
    expect(period.from).toBe('2026-11-19')
    expect(period.records.map((r) => r.day)).toEqual([
      '2026-12-01',
      '2026-12-10',
      '2026-12-18',
    ])
    expect(period.latest?.kg).toBe(61.9)
    expect(period.change).toBe(-0.5)
    expect(period.average).toBe(62.1)
    expect(
      weightPeriod([record('2026-12-18', 60)], 30, '2026-12-18'),
    ).toMatchObject({ change: null, average: 60 })
  })
})
