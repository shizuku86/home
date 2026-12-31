import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import morningText from '#/text/morning.gen'

const say = textOf(morningText)

/** The top of a routine's screen: its name, and how far it has come. */
export function StepsHeader({
  title,
  index,
  count,
}: {
  title: string
  /** The screen shown, from 0. */
  index: number
  count: number
}) {
  return (
    <header className="shrink-0">
      <div className="flex items-baseline justify-between gap-3">
        <h1 id="routine-cover-heading" className="text-n-lg font-bold">
          {title}
        </h1>
        <p data-testid="routine-count" className="text-n-muted tabular-nums">
          {say('count', { n: index + 1, count })}
        </p>
      </div>
      <div aria-hidden="true" className="mt-3 flex gap-1">
        {Array.from({ length: count }, (_, i) => (
          <span
            key={i}
            className={cn(
              'h-1 flex-1 rounded-full',
              i <= index ? 'bg-n-accent' : 'bg-n-line',
            )}
          />
        ))}
      </div>
    </header>
  )
}
