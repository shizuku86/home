import { useNow } from '#/lib/clock/use-now'

const time = new Intl.DateTimeFormat('ja-JP', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})
const day = new Intl.DateTimeFormat('ja-JP', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  weekday: 'long',
})

/** The time now to the second, and the date under it. */
export function TimePanel() {
  const now = new Date(useNow('second'))
  return (
    <section aria-label="現在時刻" className="py-10 text-center">
      <p
        className="text-6xl font-light tracking-tight tabular-nums sm:text-8xl"
        data-testid="clock-time"
      >
        {time.format(now)}
      </p>
      <p className="mt-3 text-sm text-muted-foreground">{day.format(now)}</p>
    </section>
  )
}
