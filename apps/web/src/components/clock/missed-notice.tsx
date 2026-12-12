import { Button } from '#/components/ui/button'
import { updateClock, useClock } from '#/lib/clock/clock-store'

const when = new Intl.DateTimeFormat('ja-JP', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Alarms and timers found long after their time: told, not rung. */
export function MissedNotice() {
  const { missed } = useClock()
  if (!missed.length) return null
  return (
    <section
      aria-label="鳴らせなかったアラーム"
      className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm"
    >
      <p className="font-medium">鳴らせなかったアラーム・タイマー</p>
      <ul className="mt-1 grid gap-0.5">
        {missed.map((item) => (
          <li key={item.key}>
            {when.format(new Date(item.at))}
            {item.name && <span className="ml-3">{item.name}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-muted-foreground">
        ブラウザがこのページの処理を止めていたため、時刻から10分以上たってから気づきました。
      </p>
      <Button
        className="mt-2"
        size="sm"
        variant="outline"
        onClick={() => updateClock((state) => ({ ...state, missed: [] }))}
      >
        確認した
      </Button>
    </section>
  )
}
