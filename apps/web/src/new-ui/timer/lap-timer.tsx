import { Link } from '@tanstack/react-router'

import type { lapClock } from '#/lib/clock/lap-clock'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../new-button-look'

import { textOf } from '#/lib/text/text'
import lapTimerText from '#/text/lap-timer.gen'

const say = textOf(lapTimerText)

const RADIUS = 44
const ROUND = 2 * Math.PI * RADIUS
const ring = { cx: 50, cy: 50, r: RADIUS, fill: 'none', strokeWidth: 8 }

/** The laps take turns, each drawn over the one before. */
const lapColor = (lap: number) => (lap % 2 ? 'stroke-n-accent' : 'stroke-n-ink')

export interface LapButton {
  label: string
  enabled: boolean
  onPress: () => void
}

/**
 * How long something has gone on, on a ring that goes round once in 30
 * minutes and again in another colour, beside the button that begins it
 * and the one that ends it. Each keeps its place, whatever the other does.
 */
export function LapTimer({
  label,
  clock,
  locked,
  begin,
  end,
  error,
}: {
  /** What the time is of, for a screen reader. */
  label: string
  /** The time so far; none while nothing is going on. */
  clock?: ReturnType<typeof lapClock>
  /** The records it is kept in are closed. */
  locked: boolean
  begin: LapButton
  end: LapButton
  error: string
}) {
  if (locked)
    return (
      <p className="text-n-sm text-n-muted">
        {say('locked')}{' '}
        <Link to="/life" className="text-n-accent hover:underline">
          {say('open')}
        </Link>
      </p>
    )
  return (
    <div>
      <div className="flex items-center gap-5">
        <div className="relative size-28 shrink-0">
          <svg aria-hidden="true" viewBox="0 0 100 100" className="size-full">
            <circle
              {...ring}
              className={
                clock && clock.lap > 1
                  ? lapColor(clock.lap - 1)
                  : 'stroke-n-line'
              }
            />
            {clock && clock.part > 0 && (
              // Clockwise from the top.
              <circle
                {...ring}
                strokeDasharray={`${clock.part * ROUND} ${ROUND}`}
                transform="rotate(-90 50 50)"
                className={lapColor(clock.lap)}
              />
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            {clock ? (
              <span
                role="timer"
                aria-label={label}
                className="text-n-xl leading-none font-bold tabular-nums"
              >
                {clock.text}
              </span>
            ) : (
              <span className="text-n-xl leading-none text-n-muted tabular-nums">
                0:00
              </span>
            )}
            {clock && clock.lap > 1 && (
              <span className="mt-1 text-n-xs font-bold">
                {say('lap', { lap: clock.lap })}
              </span>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-stretch gap-2">
          <button
            type="button"
            disabled={!begin.enabled}
            className={newButtonLook('primary', 'h-12 px-3')}
            onClick={begin.onPress}
          >
            {begin.label}
          </button>
          <button
            type="button"
            disabled={!end.enabled}
            className={newButtonLook(
              'secondary',
              cn('h-10 px-3 text-n-sm', !clock && 'invisible'),
            )}
            onClick={end.onPress}
          >
            {end.label}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-n-sm text-n-danger">
          {error}
        </p>
      )}
    </div>
  )
}
