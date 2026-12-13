import { beforeEach, describe, expect, it } from 'vitest'

import { clearClock, readClock, startFirst, updateClock } from './clock-store'
import type { Ringing } from './clock-store'
import type { ClockData } from './clock-data'
import { extend, giveUp, stopRinging } from './ring-actions'
import { defaultWakeAlarm } from './wake-alarm'

const ring: Ringing = {
  key: 'timer:t:1',
  kind: 'timer',
  id: 't',
  name: '',
  sound: 'beep',
  snoozeMinutes: 0,
  once: false,
  due: 1,
  startedAt: 1,
}
const failing = () => Promise.reject(new Error('offline'))
const saved: ClockData[] = []
const working = (step: (clock: ClockData) => ClockData | undefined) => {
  const next = step({
    alarms: [],
    wakeAlarm: defaultWakeAlarm,
    timers: [{ id: 't', name: '', length: 1, endsAt: 1, left: 1 }],
    presets: [],
  })
  if (next) saved.push(next)
  return Promise.resolve()
}

describe('the line of what sounds', () => {
  it('starts the ten minutes only when one comes first', () => {
    const waiting = { ...ring, key: 'b', startedAt: null }
    let state = { ...readClock(), ringing: [ring, waiting] }
    expect(startFirst(state, 50)).toBe(state)
    state = { ...state, ringing: [waiting] }
    expect(startFirst(state, 50).ringing[0].startedAt).toBe(50)
  })
})

describe('ending what sounds', () => {
  beforeEach(() => {
    clearClock()
    saved.length = 0
    updateClock((state) => ({ ...state, ringing: [ring] }))
  })

  it('keeps sounding when the stop cannot be saved', async () => {
    await expect(stopRinging(ring, failing)).rejects.toThrow('offline')
    expect(readClock().ringing).toEqual([ring])
    await expect(extend(ring, failing, 5)).rejects.toThrow('offline')
    expect(readClock().ringing).toEqual([ring])
  })

  it('goes quiet once the stop is saved', async () => {
    await stopRinging(ring, working)
    expect(saved.at(-1)?.timers).toEqual([])
    expect(readClock().ringing).toEqual([])
  })

  it('goes quiet here after ten minutes even when it cannot be saved', async () => {
    await expect(giveUp(ring, failing)).rejects.toThrow('offline')
    expect(readClock().ringing).toEqual([])
  })
})
