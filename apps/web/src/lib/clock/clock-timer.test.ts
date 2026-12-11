import { describe, expect, it } from 'vitest'

import {
  extendTimer,
  isDue,
  pauseTimer,
  remaining,
  resumeTimer,
  startTimer,
} from './clock-timer'
import { formatDuration } from './format-duration'

describe('timer', () => {
  it('counts down, pauses and resumes', () => {
    let timer = startTimer('a', '', 60_000, 0)
    expect(remaining(timer, 20_000)).toBe(40_000)
    timer = pauseTimer(timer, 20_000)
    expect(remaining(timer, 90_000)).toBe(40_000)
    expect(isDue(timer, 90_000)).toBe(false)
    timer = resumeTimer(timer, 100_000)
    expect(isDue(timer, 139_999)).toBe(false)
    expect(isDue(timer, 140_000)).toBe(true)
    expect(remaining(timer, 150_000)).toBe(0)
  })

  it('rings again a minute later when extended', () => {
    const timer = extendTimer(startTimer('a', '', 1000, 0), 5000, 60_000)
    expect(isDue(timer, 64_999)).toBe(false)
    expect(isDue(timer, 65_000)).toBe(true)
  })
})

describe('formatDuration', () => {
  it('reads minutes, hours and hundredths', () => {
    expect(formatDuration(307_420, { hundredths: true })).toBe('05:07.42')
    expect(formatDuration(3_907_000)).toBe('1:05:07')
    expect(formatDuration(-5)).toBe('00:00')
  })

  it('rounds a countdown up', () => {
    expect(formatDuration(100, { up: true })).toBe('00:01')
    expect(formatDuration(0, { up: true })).toBe('00:00')
  })
})
