const two = (n: number) => String(n).padStart(2, '0')

/**
 * `05:07`, `1:05:07`, or with hundredths `05:07.42`. A countdown rounds up
 * (`up`), so it reads 00:01 until the very end and never shows 00:00 early.
 */
export function formatDuration(
  ms: number,
  { hundredths = false, up = false } = {},
) {
  const whole = Math.max(0, ms)
  const seconds = up ? Math.ceil(whole / 1000) : Math.floor(whole / 1000)
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  const clock = h ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`
  return hundredths ? `${clock}.${two(Math.floor((whole % 1000) / 10))}` : clock
}
