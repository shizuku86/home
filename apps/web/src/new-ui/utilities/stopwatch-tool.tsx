import { updateClock, useClock } from '#/lib/clock/clock-store'
import { formatDuration } from '#/lib/clock/format-duration'
import {
  elapsed,
  lapWatch,
  pauseWatch,
  resetWatch,
  splits,
  startWatch,
} from '#/lib/clock/stopwatch'
import type { Stopwatch } from '#/lib/clock/stopwatch'
import { useNow } from '#/lib/clock/use-now'
import { NewButton } from '../new-button'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)

/**
 * The stopwatch, the same one as the clock page's: it keeps counting on
 * other pages. Its four buttons stay in their places, each pressable only
 * when it does something.
 */
export function StopwatchTool() {
  const { stopwatch } = useClock()
  const running = stopwatch.startedAt !== null
  const now = useNow(running ? 'frame' : 'still')
  // The first frame after 開始 may still hold the time before it.
  const shown = Math.max(stopwatch.before, elapsed(stopwatch, now))
  const change = (step: (watch: Stopwatch, at: number) => Stopwatch) =>
    updateClock((state) => ({
      ...state,
      stopwatch: step(state.stopwatch, Date.now()),
    }))
  const laps = splits(stopwatch.laps)
  const shortest = laps.length > 1 ? Math.min(...laps) : undefined
  const longest = laps.length > 1 ? Math.max(...laps) : undefined
  return (
    <div className="px-4 py-10">
      <p
        data-testid="stopwatch-time"
        className="text-center text-n-display leading-none font-bold tabular-nums"
      >
        {formatDuration(shown, { hundredths: true })}
      </p>
      <div className="mx-auto mt-8 grid max-w-sm grid-cols-2 gap-2">
        <NewButton disabled={running} onClick={() => change(startWatch)}>
          {say('stopwatch-panel.button')}
        </NewButton>
        <NewButton
          look="secondary"
          disabled={!running}
          onClick={() => change(pauseWatch)}
        >
          {say('stopwatch-panel.button-2')}
        </NewButton>
        <NewButton
          look="secondary"
          disabled={!running}
          onClick={() => change(lapWatch)}
        >
          {say('stopwatch-panel.button-3')}
        </NewButton>
        <NewButton
          look="secondary"
          disabled={running || shown === 0}
          onClick={() => change(resetWatch)}
        >
          {say('stopwatch-panel.button-4')}
        </NewButton>
      </div>
      {laps.length > 0 && (
        <ol className="mx-auto mt-8 max-w-sm tabular-nums">
          {laps
            .map((split, index) => (
              <li
                key={index}
                className="grid grid-cols-[1fr_auto_1fr] gap-4 border-b border-n-line py-2.5"
              >
                <span className="text-n-muted">
                  {say('stopwatch-panel.span', { value: index + 1 })}
                </span>
                <span>
                  {formatDuration(split, { hundredths: true })}
                  {split === shortest && (
                    <span className="ml-2 text-n-xs font-bold text-n-accent">
                      {say('stopwatch-panel.span-2')}
                    </span>
                  )}
                  {split === longest && split !== shortest && (
                    <span className="ml-2 text-n-xs font-bold text-n-danger">
                      {say('stopwatch-panel.span-3')}
                    </span>
                  )}
                </span>
                <span className="text-right text-n-muted">
                  {formatDuration(stopwatch.laps[index], { hundredths: true })}
                </span>
              </li>
            ))
            .reverse()}
        </ol>
      )}
    </div>
  )
}
