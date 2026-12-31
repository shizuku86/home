// The evening's hours (docs/evening.md), in Japan wherever the device or
// the server's clock is: the page covers the phone by them, and the server
// wakes the iOS app at them (apps/api/wrangler.jsonc, `crons`).

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** Japan's time ahead of UTC; it has no summer time. */
const JAPAN = 9 * HOUR

/** 部屋の明るさを下げる. */
export const LIGHTS_HOUR = 22
/** おやすみ. */
export const BED_HOUR = 23
/** An evening not ended by おやすみ lets the phone go at this hour. */
export const EVENING_ENDS_HOUR = 5

/** The evening holding `now` (ms), or the one to come that day. */
export function eveningOf(now: number) {
  const japan = now + JAPAN
  const start =
    Math.floor((japan - EVENING_ENDS_HOUR * HOUR) / DAY) * DAY - JAPAN
  return {
    /** The date it began on in Japan, as `2026-12-30`. */
    day: new Date(start + JAPAN).toISOString().slice(0, 10),
    /** When it is `hour` o'clock on that date in Japan (ms). */
    at: (hour: number) => start + hour * HOUR,
    /** When the phone is let go, done or not (ms). */
    until: start + DAY + EVENING_ENDS_HOUR * HOUR,
  }
}
