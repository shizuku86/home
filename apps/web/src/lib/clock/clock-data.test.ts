import { describe, expect, it } from 'vitest'

import { changeById, clockChange, clockOf, startingPresets } from './clock-data'
import { defaultWakeAlarm } from './wake-alarm'

describe('clock data', () => {
  it('starts with the usual lengths, and reads what it can', () => {
    expect(clockOf(undefined)).toEqual({
      alarms: [],
      wakeAlarm: defaultWakeAlarm,
      timers: [],
      presets: startingPresets,
    })
    const read = clockOf({
      clock: {
        alarms: [
          { id: 'a', time: '07:00', days: [1, 9], sound: 'odd' },
          { id: 'b', time: 'soon' },
        ],
        timers: [{ id: 't', length: 1000, left: 1000, endsAt: 5 }, { id: 'x' }],
        presets: [],
      },
    })
    expect(read.alarms).toEqual([
      expect.objectContaining({ id: 'a', days: [1], sound: 'bell', on: true }),
    ])
    expect(read.timers.map((t) => t.id)).toEqual(['t'])
    // Every length taken away stays away.
    expect(read.presets).toEqual([])
  })

  it('applies a change to the newest vault, and leaves it when nothing changes', () => {
    const vault = { other: 1, clock: { alarms: [], timers: [], presets: [] } }
    const gone = clockChange((clock) => {
      const timers = changeById(clock.timers, 'missing', () => null)
      return timers && { ...clock, timers }
    })
    expect(gone(vault)).toBeUndefined()
    const added = clockChange((clock) => ({
      ...clock,
      presets: [{ id: 'p', name: '1分', length: 60_000 }],
    }))(vault)
    expect(added?.other).toBe(1)
    expect(clockOf(added).presets).toHaveLength(1)
  })
})
