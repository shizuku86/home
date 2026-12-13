import { describe, expect, it } from 'vitest'

import { defaultWakeAlarm, wakeAlarmOf, wakeAlarmText } from './wake-alarm'

describe('the wake alarm', () => {
  it('is off until it is turned on, and reads what it can', () => {
    expect(wakeAlarmOf(undefined)).toEqual(defaultWakeAlarm)
    expect(
      wakeAlarmOf({
        on: true,
        minutesBefore: 500,
        sound: 'odd',
        snoozeMinutes: 0,
        since: 9,
      }),
    ).toEqual({
      on: true,
      minutesBefore: 120,
      sound: 'bell',
      snoozeMinutes: 1,
      since: 9,
    })
    expect(wakeAlarmOf({ on: 'yes', minutesBefore: -5 })).toMatchObject({
      on: false,
      minutesBefore: 0,
    })
  })

  it('says when it rings', () => {
    expect(wakeAlarmText(defaultWakeAlarm)).toBe('夜の制限の起床時刻に鳴ります')
    expect(wakeAlarmText({ ...defaultWakeAlarm, minutesBefore: 10 })).toBe(
      '夜の制限の起床時刻の10分前に鳴ります',
    )
  })
})
