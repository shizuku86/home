import { useEffect, useState } from 'react'

import { useNow } from '#/lib/clock/use-now'
import { currentLanguage } from '#/lib/text/language'
import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

const timeFormat = () =>
  new Intl.DateTimeFormat(currentLanguage(), {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
const dateFormat = () =>
  new Intl.DateTimeFormat(currentLanguage(), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  })

/**
 * The time to the second, and the date under it, at the top of the home's
 * right column. Drawn once in the browser: the server's time would differ.
 */
export function NewClock() {
  const now = useNow('second')
  const [shown, setShown] = useState(false)
  useEffect(() => setShown(true), [])
  const at = new Date(now)
  return (
    <section
      aria-label={say('clock')}
      className={cn(
        'rounded-2xl bg-n-surface px-5 py-4',
        !shown && 'invisible',
      )}
    >
      <time dateTime={at.toISOString()} className="block">
        <span className="block text-n-display leading-none font-bold tabular-nums">
          {timeFormat().format(at)}
        </span>
        <span className="mt-2 block text-n-sm text-n-muted">
          {dateFormat().format(at)}
        </span>
      </time>
    </section>
  )
}
