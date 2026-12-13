import { describe, expect, it } from 'vitest'

import {
  defaultNightSettings,
  nightSettingsOf,
  nightSettingsProblem,
  withDay,
} from './night-settings'
import type { NightSettings } from './night-settings'

const night = { bed: '23:00', wake: '07:00' }
const everyNight: NightSettings = {
  ...defaultNightSettings,
  days: defaultNightSettings.days.map(() => night),
}

describe('the night settings', () => {
  it('start with no night and the rules’ defaults', () => {
    expect(defaultNightSettings.days).toEqual(Array(7).fill(null))
    expect(nightSettingsProblem(defaultNightSettings)).toBeUndefined()
    expect(nightSettingsOf(everyNight)).toEqual(everyNight)
  })

  it('refuses what the app refuses', () => {
    const with_ = (change: Partial<NightSettings>) =>
      nightSettingsProblem({ ...everyNight, ...change })
    expect(with_({ graceMinutes: 121 })).toMatch('猶予')
    expect(with_({ graceMinutes: 1.5 })).toMatch('猶予')
    expect(with_({ waitMinutes: 0 })).toMatch('待ち時間')
    expect(with_({ unlockMinutes: 121 })).toMatch('使える時間')
    expect(with_({ phrase: '  短い文です  ' })).toMatch('文は')
    expect(with_({ phrase: '長'.repeat(201) })).toMatch('文は')
    expect(with_({ phrase: '長'.repeat(200) })).toBeUndefined()
    // Bed at 06:50 and a grace of 15 minutes pass the wake at 07:00.
    const days = withDay(everyNight.days, 2, { bed: '06:50', wake: '07:00' })
    expect(with_({ days })).toBe(
      '水曜日は、寝る時刻に猶予を足すと起きる時刻を過ぎます。',
    )
    // After midnight counts as late that night.
    const late = withDay(everyNight.days, 4, { bed: '01:00', wake: '09:00' })
    expect(with_({ days: late })).toBeUndefined()
  })

  it('reads only the stored shape', () => {
    for (const value of [
      null,
      [],
      { ...everyNight, days: everyNight.days.slice(1) },
      {
        ...everyNight,
        days: withDay(everyNight.days, 0, { bed: '23:00:00', wake: '07:00' }),
      },
      {
        ...everyNight,
        days: withDay(everyNight.days, 0, { bed: '24:00', wake: '07:00' }),
      },
      { ...everyNight, phrase: 1 },
      { ...everyNight, waitMinutes: 0 },
    ])
      expect(nightSettingsOf(value)).toBeUndefined()
  })
})
