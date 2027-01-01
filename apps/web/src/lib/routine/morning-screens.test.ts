import { describe, expect, it } from 'vitest'

import { morningPreset } from './morning-preset'
import {
  FINISHED,
  appMorning,
  leftMark,
  morningStage,
  screensOf,
  secondsLeft,
} from './morning-screens'
import type { MorningRecords } from './routine-morning'
import { stepsOf } from './routine-steps'

const at = (day: number, h: number, m = 0, s = 0) =>
  new Date(2026, 11, day, h, m, s)
const iso = (day: number, h: number, m = 0, s = 0) =>
  at(day, h, m, s).toISOString()

function records(change: Partial<MorningRecords> = {}): MorningRecords {
  return {
    steps: morningPreset(),
    coverFrom: '2026-12-29',
    dayStartHour: 5,
    days: [],
    sleeps: [],
    weights: [],
    ...change,
  }
}
const night = (woke: string | null) => ({
  id: 'n',
  sleptAt: iso(28, 23),
  wokeAt: woke,
})

describe('the screens', () => {
  it('are nine, with the least each takes', () => {
    expect(stepsOf(morningPreset())).toEqual(morningPreset())
    expect(
      screensOf(morningPreset()).map((s) => [
        s.steps.map((step) => step.id).join(' '),
        s.seconds,
      ]),
    ).toEqual([
      ['water toilet', 15],
      ['curtain futon', 30],
      ['radio-1', 180],
      ['radio-2', 180],
      ['shave', 60],
      ['face', 120],
      ['dryer', 60],
      ['undress laundry bath-door weight', 15],
      ['dress', 15],
    ])
  })
  it('begin with the first step even when it is to join one before', () => {
    expect(
      screensOf([
        { id: 'w', kind: 'wake', label: 'a' },
        { id: 'a', kind: 'check', label: 'a', together: true },
      ]),
    ).toHaveLength(1)
  })
})

describe('the morning', () => {
  it('asks おはよう from the day’s start, from the first covered day', () => {
    const asleep = records({ sleeps: [night(null)] })
    expect(morningStage(asleep, at(28, 23, 30))).toBeUndefined()
    expect(morningStage(asleep, at(29, 4, 59))).toBeUndefined()
    expect(morningStage(asleep, at(29, 5))).toMatchObject({
      kind: 'wake',
      day: '2026-12-29',
    })
    // Every day, or not yet.
    expect(
      morningStage({ ...asleep, coverFrom: undefined }, at(29, 7))?.kind,
    ).toBe('wake')
    expect(
      morningStage({ ...asleep, coverFrom: '2026-12-30' }, at(29, 7)),
    ).toBeUndefined()
  })

  it('stops asking at noon, or 12 hours after an おやすみ', () => {
    expect(morningStage(records(), at(29, 11, 59))?.kind).toBe('wake')
    expect(morningStage(records(), at(29, 12))).toBeUndefined()
    const late = records({
      sleeps: [{ id: 'n', sleptAt: iso(29, 4), wokeAt: null }],
    })
    expect(morningStage(late, at(29, 15, 59))?.kind).toBe('wake')
    expect(morningStage(late, at(29, 16))).toBeUndefined()
  })

  it('does not ask again who woke just before the day began', () => {
    const early = records({ sleeps: [night(iso(29, 4, 30))] })
    expect(morningStage(early, at(29, 5, 10))).toBeUndefined()
  })

  it('goes a screen at a time, each counted from the last left', () => {
    const woke = records({ sleeps: [night(iso(29, 6, 30))] })
    const first = morningStage(woke, at(29, 6, 30, 5))
    expect(first).toMatchObject({
      kind: 'screen',
      index: 0,
      count: 9,
      leaves: leftMark('water'),
    })
    if (first?.kind !== 'screen') throw new Error('no screen')
    expect(secondsLeft(first, at(29, 6, 30, 5).getTime())).toBe(10)
    expect(secondsLeft(first, at(29, 6, 30, 15).getTime())).toBe(0)
    // A clock behind the one that recorded it: never more than the least.
    expect(secondsLeft(first, at(29, 6, 20).getTime())).toBe(15)

    const second = morningStage(
      {
        ...woke,
        days: [
          {
            id: 'd',
            day: '2026-12-29',
            done: { [leftMark('water')]: iso(29, 6, 31) },
          },
        ],
      },
      at(29, 6, 31, 10),
    )
    expect(second).toMatchObject({
      index: 1,
      openedAt: at(29, 6, 31).getTime(),
      seconds: 30,
    })
  })

  it('ends with the last screen, or three hours after おはよう', () => {
    const woke = records({ sleeps: [night(iso(29, 6))] })
    expect(morningStage(woke, at(29, 8, 59))?.kind).toBe('screen')
    expect(morningStage(woke, at(29, 9))).toBeUndefined()
    const done = Object.fromEntries(
      screensOf(woke.steps)
        .slice(0, -1)
        .map((s) => [leftMark(s.steps[0].id), iso(29, 6, 10)]),
    )
    const day = { id: 'd', day: '2026-12-29', done }
    expect(morningStage({ ...woke, days: [day] }, at(29, 6, 20))).toMatchObject(
      { index: 8, leaves: FINISHED },
    )
    const finished = {
      ...woke,
      days: [{ ...day, done: { ...done, [FINISHED]: iso(29, 6, 20) } }],
    }
    expect(morningStage(finished, at(29, 6, 20))).toBeUndefined()
  })
})

describe('what the iOS app is told', () => {
  it('is until when it is shielded and from when a morning starts', () => {
    const every = records({ coverFrom: undefined })
    expect(appMorning(every, at(29, 20))).toMatchObject({
      until: null,
      evening: false,
      from: at(29, 5).getTime(),
    })
    // The evening before, used from tomorrow.
    expect(appMorning(records(), at(28, 22))).toMatchObject({
      until: null,
      evening: false,
      from: at(29, 5).getTime(),
    })
    expect(
      appMorning(records({ sleeps: [night(null)] }), at(29, 6)),
    ).toMatchObject({
      until: at(29, 12).getTime(),
      evening: false,
      from: at(29, 5).getTime(),
    })
    expect(
      appMorning(records({ sleeps: [night(iso(29, 6))] }), at(29, 6, 1)),
    ).toMatchObject({
      until: at(29, 9).getTime(),
      evening: false,
      from: at(30, 5).getTime(),
    })
  })
})
