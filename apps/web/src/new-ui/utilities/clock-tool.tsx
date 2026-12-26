import { useEffect, useState } from 'react'

import { useNow } from '#/lib/clock/use-now'
import { currentLanguage } from '#/lib/text/language'
import { cn } from '#/lib/utils'
import { MissedNotice } from './clock-parts'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const sayClock = textOf(clockText)

/**
 * The time now, large, to the second, and the date under it (as the old
 * clock page's 時刻). Drawn once in the browser: the server's time would
 * differ.
 */
export function ClockTool() {
  const now = useNow('second')
  const [shown, setShown] = useState(false)
  useEffect(() => setShown(true), [])
  const at = new Date(now)
  const time = new Intl.DateTimeFormat(currentLanguage(), {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
  const day = new Intl.DateTimeFormat(currentLanguage(), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  })
  return (
    <div className="px-4">
      <MissedNotice />
      <section
        aria-label={sayClock('time-panel.aria-label')}
        className={cn('py-16 text-center', !shown && 'invisible')}
      >
        <time dateTime={at.toISOString()} className="block">
          <span
            data-testid="clock-time"
            className="block text-[clamp(3rem,14vw,6rem)] leading-none font-bold tracking-tight tabular-nums"
          >
            {time.format(at)}
          </span>
          <span className="mt-4 block text-n-muted">{day.format(at)}</span>
        </time>
      </section>
    </div>
  )
}
