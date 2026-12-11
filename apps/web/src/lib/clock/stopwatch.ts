/**
 * A stopwatch as plain values: the time counted before the last start, when
 * it was started (or null while paused), and the total at each lap. The
 * time shown is worked out from the clock, so it keeps counting while no
 * page shows it.
 */
export interface Stopwatch {
  startedAt: number | null
  before: number
  laps: number[]
}

export const idleStopwatch: Stopwatch = {
  startedAt: null,
  before: 0,
  laps: [],
}

export const elapsed = (watch: Stopwatch, now: number) =>
  watch.before + (watch.startedAt === null ? 0 : now - watch.startedAt)

export const startWatch = (watch: Stopwatch, now: number): Stopwatch =>
  watch.startedAt === null ? { ...watch, startedAt: now } : watch

export const pauseWatch = (watch: Stopwatch, now: number): Stopwatch =>
  watch.startedAt === null
    ? watch
    : { ...watch, before: elapsed(watch, now), startedAt: null }

export const lapWatch = (watch: Stopwatch, now: number): Stopwatch =>
  watch.startedAt === null
    ? watch
    : { ...watch, laps: [...watch.laps, elapsed(watch, now)] }

/** Back to zero; only while paused, so a running count is never lost. */
export const resetWatch = (watch: Stopwatch): Stopwatch =>
  watch.startedAt === null ? idleStopwatch : watch

/** Each lap's own time: the total at it less the total at the one before. */
export const splits = (laps: number[]) =>
  laps.map((total, index) => total - (index ? laps[index - 1] : 0))
