import { describe, expect, it, vi } from 'vitest'

import {
  SLEEP_OPEN_TIMEOUT_MS,
  SleepLocked,
  averageClock,
  morning,
  setSleepRoute,
  sleepRequest,
  nightsOf,
  oneNight,
  recordedSince,
  sleepDayStart,
  typedMoment,
} from './sleep'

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
  it('fails a request when the records never open', async () => {
    vi.useFakeTimers()
    try {
      setSleepRoute(new Promise<never>(() => undefined))
      const request = sleepRequest('?limit=20')
      const settled = expect(request).rejects.toThrow('開けませんでした')
      await vi.advanceTimersByTimeAsync(SLEEP_OPEN_TIMEOUT_MS)
      await settled
    } finally {
      vi.useRealTimers()
      setSleepRoute({ kind: 'server' })
    }
  })

  it('refuses at once while the keys are closed, and answers sealed requests in the tab', async () => {
    try {
      setSleepRoute({ kind: 'locked' })
      await expect(sleepRequest('')).rejects.toBeInstanceOf(SleepLocked)
      setSleepRoute({
        kind: 'sealed',
        request: async (method, path) => ({
          status: 200,
          json: { method, path },
        }),
        settings: async (method, body) => ({
          status: 200,
          json: { method, settings: body },
        }),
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
      setSleepRoute({ kind: 'server' })
    }
  })
})
