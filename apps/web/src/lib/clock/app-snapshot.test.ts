import { describe, expect, it } from 'vitest'

import { appActionsOf, appSnapshot, applyAppActions } from './app-snapshot'
import type { ClockData } from './clock-data'

const clock: ClockData = {
  alarms: [
    {
      id: 'a',
      time: '07:00',
      days: [],
      date: '2026-12-13',
      name: '朝',
      sound: 'bell',
      snoozeMinutes: 5,
      on: true,
      since: 1,
    },
  ],
  timers: [{ id: 't', name: 'お茶', length: 180_000, endsAt: 500, left: 1 }],
  wakeAlarm: {
    on: true,
    minutesBefore: 10,
    sound: 'soft',
    snoozeMinutes: 5,
    since: 2,
  },
  presets: [],
}

describe('the clock handed to the Windows app', () => {
  it('hands over what rings, with the version as text', () => {
    const sent = appSnapshot('u', 12n, clock)
    expect(sent.version).toBe('12')
    expect(sent.timers).toEqual([{ id: 't', name: 'お茶', endsAt: 500 }])
    expect(sent.alarms[0]).toMatchObject({ time: '07:00', snoozeMinutes: 5 })
    expect(sent.wakeAlarm).toEqual(clock.wakeAlarm)
    expect(sent).not.toHaveProperty('presets')
    const long = appSnapshot('u', 1n, {
      ...clock,
      timers: [{ ...clock.timers[0], name: 'あ'.repeat(150) }],
    })
    expect(long.timers[0].name).toHaveLength(100)
  })

  it('reads only the changes it knows', () => {
    expect(
      appActionsOf([
        { id: '1', kind: 'stopTimer', timer: 't' },
        { id: '2', kind: 'timerEndsAt', timer: 't' },
        { id: '3', kind: 'erase' },
        'x',
      ]),
    ).toEqual([{ id: '1', kind: 'stopTimer', timer: 't' }])
    expect(appActionsOf(null)).toEqual([])
  })

  it("makes the app's changes, and none to what is gone", () => {
    const next = applyAppActions(
      clock,
      [
        { id: '1', kind: 'timerEndsAt', timer: 't', endsAt: 60_100 },
        { id: '2', kind: 'alarmOff', alarm: 'a' },
      ],
      100,
    )
    expect(next?.timers[0]).toMatchObject({ endsAt: 60_100, left: 60_000 })
    expect(next?.alarms[0].on).toBe(false)
    expect(
      applyAppActions(
        clock,
        [{ id: '3', kind: 'stopTimer', timer: 'gone' }],
        100,
      ),
    ).toBeUndefined()
    expect(
      applyAppActions(clock, [{ id: '4', kind: 'stopTimer', timer: 't' }], 100)
        ?.timers,
    ).toEqual([])
  })
})
