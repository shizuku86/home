import { describe, expect, it } from 'vitest'

import {
  elapsed,
  idleStopwatch,
  lapWatch,
  pauseWatch,
  resetWatch,
  splits,
  startWatch,
} from './stopwatch'

describe('stopwatch', () => {
  it('counts from the clock, across a pause', () => {
    let watch = startWatch(idleStopwatch, 1000)
    expect(elapsed(watch, 3500)).toBe(2500)
    watch = pauseWatch(watch, 3500)
    expect(elapsed(watch, 9000)).toBe(2500)
    watch = startWatch(watch, 10_000)
    expect(elapsed(watch, 10_500)).toBe(3000)
  })

  it('keeps laps as totals and splits them', () => {
    let watch = startWatch(idleStopwatch, 0)
    watch = lapWatch(watch, 1200)
    watch = lapWatch(watch, 3000)
    expect(watch.laps).toEqual([1200, 3000])
    expect(splits(watch.laps)).toEqual([1200, 1800])
  })

  it('does nothing out of turn', () => {
    const running = startWatch(idleStopwatch, 0)
    expect(startWatch(running, 500)).toBe(running)
    expect(resetWatch(running)).toBe(running)
    expect(lapWatch(idleStopwatch, 500)).toBe(idleStopwatch)
    expect(pauseWatch(idleStopwatch, 500)).toBe(idleStopwatch)
    expect(resetWatch(pauseWatch(running, 500))).toBe(idleStopwatch)
  })
})
