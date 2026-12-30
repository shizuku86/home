import { describe, expect, it } from 'vitest'

import { eveningStage } from './evening-stage'
import { morningPreset } from './morning-preset'
import { appMorning } from './morning-screens'
import type { MorningRecords } from './routine-morning'

/** A time in Japan, whatever this computer's clock is set to. */
const at = (day: number, clock: string) =>
  new Date(`2026-12-${day}T${clock}:00+09:00`)
const iso = (day: number, clock: string) => at(day, clock).toISOString()

const records = (change: Partial<MorningRecords> = {}): MorningRecords => ({
  steps: morningPreset(),
  dayStartHour: 5,
  days: [],
  sleeps: [],
  weights: [],
  ...change,
})
const slept = (from: string, to: string | null, nap?: boolean) =>
  records({ sleeps: [{ id: 's', sleptAt: from, wokeAt: to, nap }] })
const lit = (day: string) => [
  { id: 'd', day, done: { 'evening:lights': iso(30, '22:01') } },
]

describe('the evening', () => {
  it('asks for the lights at 22:00 and for おやすみ at 23:00, until 5:00', () => {
    expect(eveningStage(records(), at(30, '21:59'))).toBeUndefined()
    expect(eveningStage(records(), at(30, '22:00'))).toMatchObject({
      day: '2026-12-30',
      task: { kind: 'check', mark: 'evening:lights' },
      until: at(31, '05:00').getTime(),
    })
    const done = records({ days: lit('2026-12-30') })
    expect(eveningStage(done, at(30, '22:59'))).toBeUndefined()
    expect(eveningStage(done, at(30, '23:00'))?.task.kind).toBe('sleep')
    expect(eveningStage(done, at(31, '04:59'))).toMatchObject({
      day: '2026-12-30',
      task: { kind: 'sleep' },
    })
    expect(eveningStage(done, at(31, '05:00'))).toBeUndefined()
    // The lights not done by then are still asked first.
    expect(eveningStage(records(), at(30, '23:30'))?.task.kind).toBe('check')
  })

  it('ends with a night’s sleep, not with a moment’s or a nap', () => {
    const late = at(31, '03:00')
    expect(eveningStage(slept(iso(30, '21:30'), null), late)).toBeUndefined()
    expect(
      eveningStage(slept(iso(30, '23:00'), iso(31, '02:00')), late),
    ).toBeUndefined()
    // おやすみ and at once おはよう is no way around it.
    expect(
      eveningStage(slept(iso(30, '23:00'), iso(30, '23:01')), late),
    ).toBeDefined()
    expect(
      eveningStage(slept(iso(30, '18:30'), iso(30, '21:40'), true), late),
    ).toBeDefined()
    // The night before is not this one's.
    expect(
      eveningStage(slept(iso(29, '23:00'), iso(30, '07:00')), late),
    ).toBeDefined()
  })

  it('begins on the first covered day', () => {
    const from = records({ coverFrom: '2026-12-31' })
    expect(eveningStage(from, at(30, '23:30'))).toBeUndefined()
    expect(eveningStage(from, at(31, '22:30'))).toBeDefined()
  })

  it('is told to the iOS app as the evening’s', () => {
    expect(appMorning(records(), at(30, '22:30'))).toMatchObject({
      until: at(31, '05:00').getTime(),
      evening: true,
    })
    expect(
      appMorning(records({ days: lit('2026-12-30') }), at(30, '22:30')),
    ).toMatchObject({ until: null, evening: false })
  })
})
