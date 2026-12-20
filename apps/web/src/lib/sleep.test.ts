import { describe, expect, it } from 'vitest'

import { SpaceLocked } from './sealed-space/space-route'
import { typedMoment } from './sleep/moment-input'
import { columnsOf } from '#/components/sleep-analysis/sleep-columns'
import { parseSleepShare, sleepShareOf } from './shared-sleep'
import { averageClock, nightsOf } from './sleep/nights'
import { oneNight } from './sleep/one-night'
import { morning, recordedSince, sleepDayStart } from './sleep/sleep-day'
import { sleepRequest, sleepRoute } from './sleep/sleep-route'

const at = (text: string) => new Date(text)

describe('the sleep day', () => {
  it('begins at the chosen hour, so after midnight is still the last day', () => {
    expect(sleepDayStart(at('2026-12-03T04:59:00'), 5)).toEqual(
      at('2026-12-02T05:00:00'),
    )
    expect(sleepDayStart(at('2026-12-03T05:00:00'), 5)).toEqual(
      at('2026-12-03T05:00:00'),
    )
    expect(sleepDayStart(at('2026-12-03T23:30:00'), 0)).toEqual(
      at('2026-12-03T00:00:00'),
    )
  })

  it('counts a record when either time falls in the day', () => {
    const start = at('2026-12-03T05:00:00')
    const record = (sleptAt: string | null, wokeAt: string | null) => ({
      id: 'r',
      sleptAt: sleptAt && at(sleptAt).toISOString(),
      wokeAt: wokeAt && at(wokeAt).toISOString(),
    })
    expect(
      recordedSince(
        [record('2026-12-02T23:00:00', '2026-12-03T07:00:00')],
        start,
      ),
    ).toBe(true)
    expect(recordedSince([record('2026-12-03T01:00:00', null)], start)).toBe(
      false,
    )
    expect(recordedSince([], start)).toBe(false)
    // A time typed for a later day does not count for today.
    expect(recordedSince([record(null, '2026-12-05T07:00:00')], start)).toBe(
      false,
    )
    expect(recordedSince([record(null, '2026-12-04T04:59:00')], start)).toBe(
      true,
    )
  })

  it('says おはよう first in the morning', () => {
    expect(morning(at('2026-12-03T07:00:00'), 5)).toBe(true)
    expect(morning(at('2026-12-03T22:00:00'), 5)).toBe(false)
    expect(morning(at('2026-12-04T01:00:00'), 5)).toBe(false)
  })

  it('tells a waking time recorded alone that ends the night before', () => {
    const night = {
      id: 'night',
      sleptAt: at('2026-12-02T23:00:00').toISOString(),
      wokeAt: null,
    }
    const wake = (time: string) => ({
      id: 'wake',
      sleptAt: null,
      wokeAt: at(time).toISOString(),
    })
    expect(oneNight(night, wake('2026-12-03T07:00:00'))).toBe(true)
    expect(oneNight(night, wake('2026-12-04T07:00:00'))).toBe(false)
    expect(oneNight(night, wake('2026-12-02T22:00:00'))).toBe(false)
    expect(oneNight(undefined, wake('2026-12-03T07:00:00'))).toBe(false)
    expect(
      oneNight(
        { ...night, wokeAt: night.sleptAt },
        wake('2026-12-03T07:00:00'),
      ),
    ).toBe(false)
  })

  it('takes a typed time still to come as yesterday’s, unless the date was set', () => {
    const now = at('2026-12-03T07:00:00')
    const typed = (time: string, dateChanged = false) =>
      typedMoment({ date: '2026-12-03', time, dateChanged }, now)
    expect(typed('')).toBe(now)
    expect(typed('06:30')).toEqual(at('2026-12-03T06:30:00'))
    expect(typed('23:30')).toEqual(at('2026-12-02T23:30:00'))
    expect(typed('23:30', true)).toBeUndefined()
  })

  it('counts each night on the day it ended, and averages over midnight', () => {
    const night = (slept: string, woke: string) => ({
      id: slept,
      sleptAt: at(slept).toISOString(),
      wokeAt: at(woke).toISOString(),
    })
    const nights = nightsOf(
      [
        night('2026-12-02T23:00:00', '2026-12-03T07:00:00'),
        night('2026-12-04T01:00:00', '2026-12-04T08:30:00'),
        {
          sleptAt: null,
          wokeAt: at('2026-12-05T07:00:00').toISOString(),
        },
      ],
      5,
    )
    expect(nights.map((n) => [n.day, n.hours])).toEqual([
      ['2026-12-03', 8],
      ['2026-12-04', 7.5],
    ])
    // 23:00 and 01:00 average to midnight.
    expect(averageClock(nights.map((n) => n.sleptAt))).toBe(0)
    expect(averageClock([])).toBeUndefined()
    // Around noon too.
    expect(
      averageClock([at('2026-12-03T11:30:00'), at('2026-12-03T12:30:00')]),
    ).toBe(720)
  })
})

describe('where the records requests go', () => {
  it('refuses while the keys are closed, and answers the records and the settings in the tab', async () => {
    try {
      sleepRoute.set({ kind: 'locked' })
      await expect(sleepRequest('')).rejects.toBeInstanceOf(SpaceLocked)
      sleepRoute.set({
        kind: 'open',
        engine: {
          request: async (method: string, path: string) => ({
            status: 200,
            json: { method, path },
          }),
          settings: async (method: string, body?: unknown) => ({
            status: 200,
            json: { method, settings: body },
          }),
          nightEvents: async () => [],
          nightMarks: async () => [],
          nightSettings: {
            get: async () => undefined,
            put: async () => undefined,
          },
          weights: {
            list: async () => [],
            record: async () => ({ id: '', day: '', kg: 0, updatedAt: '' }),
            remove: async () => undefined,
          },
          routine: {
            steps: async () => [],
            saveSteps: async () => [],
            days: async () => [],
            mark: async () => undefined,
          },
          cleaning: {
            chores: async () => [],
            saveChores: async () => [],
            days: async () => [],
            mark: async () => undefined,
          },
        },
      })
      expect(
        await sleepRequest('/wake', { method: 'POST', body: '{}' }),
      ).toEqual({ method: 'POST', path: '/wake' })
      // The settings are kept encrypted too.
      expect(
        await sleepRequest('/settings', {
          method: 'PUT',
          body: '{"prompt":false}',
        }),
      ).toEqual({ method: 'PUT', settings: { prompt: false } })
    } finally {
      sleepRoute.set(undefined)
    }
  })
})

describe('naps', () => {
  it('are counted apart from the night, and shared as naps', () => {
    const hour = 3_600_000
    // Yesterday's sleep day, from 05:00: its night ended at 07:00, and a
    // 40-minute nap began at 13:00.
    const yesterday = sleepDayStart(new Date(), 5).getTime() - 24 * hour
    const on = (hours: number) =>
      new Date(yesterday + (hours - 5) * hour).toISOString()
    const records = [
      { sleptAt: on(-1), wokeAt: on(7) },
      { sleptAt: on(13), wokeAt: on(13 + 2 / 3), nap: true },
    ]
    const nights = nightsOf(records, 5)
    expect(nights.map((n) => n.nap)).toEqual([false, true])
    const [column, today] = columnsOf(nights, 2, 5)
    expect(column.hours).toBe(8)
    expect(column.nights).toHaveLength(1)
    expect(column.naps).toHaveLength(1)
    expect(column.napHours).toBeCloseTo(2 / 3)
    expect(today).toMatchObject({ hours: null, napHours: null })

    const text = sleepShareOf(records, 5)
    expect(text.match(/"nap":true/g)).toHaveLength(1)
    // The newest first.
    expect(parseSleepShare(text)?.records.map((r) => !!r.nap)).toEqual([
      true,
      false,
    ])
  })
})
