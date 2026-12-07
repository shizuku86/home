/** A stored time (milliseconds) as the APIs showed it. */
export const isoOf = (ms: number) => new Date(ms).toISOString()

/** Later than before, so a change in the same millisecond still counts. */
export const nextUpdated = (now: number, previous: number) =>
  Math.max(now, previous + 1)
