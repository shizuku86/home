/** How long once round the ring of a timer is (new-ui/timer). */
const LAP_MINUTES = 30
const LAP_MS = LAP_MINUTES * 60_000

/** A length of time: as 12:05 (1:12:05), and how far round the ring. */
export function lapClock(ms: number) {
  const length = Math.max(0, ms)
  const seconds = Math.floor(length / 1000)
  const minutes = Math.floor(seconds / 60)
  // 30:00 is still a full lap; the next begins with 31 minutes.
  const lap = Math.max(1, Math.ceil(minutes / LAP_MINUTES))
  const two = (value: number) => String(value).padStart(2, '0')
  return {
    text:
      minutes < 60
        ? `${minutes}:${two(seconds % 60)}`
        : `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(seconds % 60)}`,
    lap,
    /** Of this lap, from 0 to 1. */
    part: Math.min(1, length / LAP_MS - (lap - 1)),
  }
}
