import { Link } from '@tanstack/react-router'

import { gumClock } from '#/lib/gum/gum'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../new-button-look'
import type { useGum } from './use-gum'

import { textOf } from '#/lib/text/text'
import gumText from '#/text/gum.gen'

const say = textOf(gumText)

const RADIUS = 44
const ROUND = 2 * Math.PI * RADIUS

/** One lap, drawn clockwise from the top. */
function Lap({ part, className }: { part: number; className: string }) {
  if (part <= 0) return null
  return (
    <circle
      cx="50"
      cy="50"
      r={RADIUS}
      fill="none"
      strokeWidth="8"
      strokeDasharray={`${part * ROUND} ${ROUND}`}
      transform="rotate(-90 50 50)"
      className={className}
    />
  )
}

/**
 * How long the gum has been chewed, on a ring that goes round once in 30
 * minutes and then again in another colour, beside ガムを噛む and
 * 噛み終わった. Each keeps its place, whatever the other does.
 */
export function GumTimer({ gum }: { gum: ReturnType<typeof useGum> }) {
  const { status, state, now } = gum
  const chewing = state?.chewing
  const clock = chewing && gumClock(chewing.since, now)
  if (status === 'locked')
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
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            className="size-full"
            data-lap={clock?.lap}
          >
            <circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              strokeWidth="8"
              className="stroke-n-line"
            />
            {clock && (
              <Lap
                part={clock.lap === 2 ? 1 : clock.part}
                className="stroke-n-accent"
              />
            )}
            {clock?.lap === 2 && (
              <Lap part={clock.part} className="stroke-n-ink" />
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            {clock ? (
              <span
                role="timer"
                aria-label={say('time')}
                className="text-n-xl leading-none font-bold tabular-nums"
              >
                {clock.text}
              </span>
            ) : (
              <span className="text-n-xl leading-none text-n-muted tabular-nums">
                0:00
              </span>
            )}
            {clock?.lap === 2 && (
              <span className="mt-1 text-n-xs font-bold">
                {say('second-lap')}
              </span>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col items-stretch gap-2">
          <button
            type="button"
            disabled={!gum.canChew}
            className={newButtonLook('primary', 'h-12 px-3')}
            onClick={() => void gum.chew()}
          >
            {say('chew')}
          </button>
          <button
            type="button"
            disabled={!gum.canEnd}
            className={newButtonLook(
              'secondary',
              cn('h-10 px-3 text-n-sm', !chewing && 'invisible'),
            )}
            onClick={() => void gum.end()}
          >
            {say('end')}
          </button>
        </div>
      </div>
      {gum.error && (
        <p role="alert" className="mt-2 text-n-sm text-n-danger">
          {gum.error}
        </p>
      )}
    </div>
  )
}
