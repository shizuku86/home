import { useNow } from '#/lib/clock/use-now'
import { gumSpan } from '#/lib/gum/gum'
import type { GumMeal, GumSpan } from '#/lib/gum/gum'
import { clock } from '../life/life-row'

import { textOf } from '#/lib/text/text'
import gumText from '#/text/gum.gen'

const say = textOf(gumText)

const clockOf = (at: number) => clock(new Date(at).toISOString())

function textOfSpan({ since, until, minutes, chewing }: GumSpan) {
  const from = clockOf(since)
  if (chewing) return say('span-now', { from })
  return until === undefined || minutes === undefined
    ? say('span-unknown', { from })
    : say('span', { from, to: clockOf(until), minutes })
}

/** When the gum of a meal record was chewed, under what it was. */
export function GumTimes({
  meal,
  meals,
  className,
}: {
  meal: GumMeal
  /** The records it is among. */
  meals: GumMeal[]
  className?: string
}) {
  const now = useNow('second')
  const span = gumSpan(meal, meals, now)
  return span ? <span className={className}>{textOfSpan(span)}</span> : null
}
