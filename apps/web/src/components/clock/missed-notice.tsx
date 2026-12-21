import { Button } from '#/components/ui/button'
import { updateClock, useClock } from '#/lib/clock/clock-store'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)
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
      aria-label={say('missed-notice.aria-label')}
      className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm"
    >
      <p className="font-medium">{say('missed-notice.p')}</p>
      <ul className="mt-1 grid gap-0.5">
        {missed.map((item) => (
          <li key={item.key}>
            {when.format(new Date(item.at))}
            {item.name && <span className="ml-3">{item.name}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-muted-foreground">
        {say('missed-notice.p-2')}
      </p>
      <Button
        className="mt-2"
        size="sm"
        variant="outline"
        onClick={() => updateClock((state) => ({ ...state, missed: [] }))}
      >
        {say('missed-notice.button')}
      </Button>
    </section>
  )
}
