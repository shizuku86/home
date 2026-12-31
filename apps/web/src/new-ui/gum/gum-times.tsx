import { useNow } from '#/lib/clock/use-now'
import { chewedSeconds, piecesIn } from '#/lib/gum/gum'
import type { GumMeal } from '#/lib/gum/gum'
import { cn } from '#/lib/utils'
import { gumLine, lengthText } from './gum-line'

import { textOf } from '#/lib/text/text'
import gumText from '#/text/gum.gen'

const say = textOf(gumText)

/**
 * When each piece of a meal record was chewed and for how long, under what
 * it was; of several, what they come to as well.
 */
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
  const { pieces, chewing } = piecesIn(meal, meals, now)
  const total = chewedSeconds(pieces)
  return (
    <div className={cn('text-n-muted tabular-nums', className)}>
      <ol aria-label={say('times')} className="grid gap-0.5">
        {pieces.map((piece) => (
          <li key={piece.since}>
            {gumLine(piece, piece === chewing, chewedSeconds([piece]))}
          </li>
        ))}
      </ol>
      {pieces.length > 1 && total > 0 && (
        <p className="mt-0.5 font-bold">
          {say('total', { length: lengthText(total) })}
        </p>
      )}
    </div>
  )
}
