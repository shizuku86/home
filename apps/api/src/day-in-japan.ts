/** The day it is in Japan at `now` (ms), YYYY-MM-DD. */
export const dayInJapan = (now: number) =>
  new Date(now + 9 * 3_600_000).toISOString().slice(0, 10)
