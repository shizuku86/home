import { describe, expect, it } from 'vitest'

import { eveningFree, eveningProgress, eveningStage } from './evening-stage'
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
const marks = (...ids: string[]) =>
  Object.fromEntries(ids.map((id) => [`evening:${id}`, iso(30, '22:01')]))
const allDone = (day: string) => [
  {
    id: 'd',
    day,
    done: marks('lights', 'teeth', 'rice', 'cooker', 'stretch', 'alarm'),
  },
]

describe('the evening', () => {
  it('asks for the lights at 22:00 and for おやすみ at 23:00, until 5:00', () => {
    expect(eveningStage(records(), at(30, '21:59'))).toBeUndefined()
    expect(eveningStage(records(), at(30, '22:00'))).toMatchObject({
      day: '2026-12-30',
      task: { kind: 'check', mark: 'evening:lights' },
      until: at(31, '05:00').getTime(),
    })
    const done = records({ days: allDone('2026-12-30') })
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

  it('asks one thing at a time, in order', () => {
    const next = (...done: string[]) =>
      eveningStage(
        records({
          days: [{ id: 'd', day: '2026-12-30', done: marks(...done) }],
        }),
        at(30, '22:10'),
      )
    expect(next()).toMatchObject({ index: 0, count: 6 })
    expect(next('lights')).toMatchObject({
      task: { mark: 'evening:teeth' },
      index: 1,
    })
    expect(next('lights', 'teeth')?.task).toMatchObject({
      mark: 'evening:rice',
    })
    expect(next('lights', 'teeth', 'rice')?.task).toMatchObject({
      mark: 'evening:cooker',
    })
    expect(next('lights', 'teeth', 'rice', 'cooker')).toMatchObject({
      task: { mark: 'evening:stretch' },
      index: 4,
    })
    const five = ['lights', 'teeth', 'rice', 'cooker', 'stretch']
    expect(next(...five)).toMatchObject({
      task: { mark: 'evening:alarm' },
      index: 5,
    })
    expect(next(...five, 'alarm')).toBeUndefined()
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

  it('lets the other apps go for the alarm, until 23:00', () => {
    const left = records({
      days: [
        {
          id: 'd',
          day: '2026-12-30',
          done: marks('lights', 'teeth', 'rice', 'cooker', 'stretch'),
        },
      ],
    })
    expect(eveningStage(left, at(30, '22:59'))?.held).toBe(false)
    expect(appMorning(left, at(30, '22:59'))).toMatchObject({
      until: null,
      evening: false,
    })
    expect(appMorning(left, at(30, '23:00'))).toMatchObject({
      until: at(31, '05:00').getTime(),
      evening: true,
    })
  })

  it('can be begun early from 18:00, straight on to おやすみ', () => {
    expect(eveningStage(records(), at(30, '17:59'), true)).toBeUndefined()
    expect(eveningStage(records(), at(30, '18:00'), true)).toMatchObject({
      task: { mark: 'evening:lights' },
    })
    expect(eveningStage(records(), at(30, '18:00'))).toBeUndefined()
    const done = records({ days: allDone('2026-12-30') })
    expect(eveningStage(done, at(30, '20:00'), true)?.task.kind).toBe('sleep')
    expect(
      eveningStage(slept(iso(30, '20:00'), null), at(30, '20:10'), true),
    ).toBeUndefined()
    expect(eveningProgress(records(), at(30, '17:59'))).toMatchObject({
      done: 0,
      count: 6,
      open: false,
    })
    expect(eveningProgress(done, at(30, '20:00'))).toMatchObject({
      done: 6,
      doneAt: iso(30, '22:01'),
      open: true,
    })
  })

  it('done early, holds nothing at 22:00 but at 23:00', () => {
    const done = records({ days: allDone('2026-12-30') })
    expect(eveningFree(records(), at(30, '21:00'))).toBeNull()
    expect(eveningFree(done, at(30, '21:00'))).toBe(at(30, '22:59').getTime())
    expect(eveningFree(done, at(30, '23:00'))).toBeNull()
    // Slept through already, or asleep still (the night's shield holds).
    const early = slept(iso(30, '18:30'), iso(30, '22:00'))
    expect(eveningFree(early, at(30, '22:10'))).toBe(at(31, '05:00').getTime())
    expect(
      eveningFree(slept(iso(30, '20:00'), null), at(30, '22:00')),
    ).toBeNull()
  })

  it('is told to the iOS app as the evening’s', () => {
    expect(appMorning(records(), at(30, '22:30'))).toMatchObject({
      until: at(31, '05:00').getTime(),
      evening: true,
    })
    expect(
      appMorning(records({ days: allDone('2026-12-30') }), at(30, '22:30')),
    ).toMatchObject({ until: null, evening: false })
  })
})
