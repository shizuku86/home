import { Button } from '#/components/ui/button'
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

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)
/**
 * The stopwatch: its four buttons always in the same places, each pressable
 * only when it does something.
 */
export function StopwatchPanel() {
  const { stopwatch } = useClock()
  const running = stopwatch.startedAt !== null
  const now = useNow(running ? 'frame' : 'still')
  const shown = elapsed(stopwatch, now)
  const change = (step: (watch: Stopwatch, at: number) => Stopwatch) =>
    updateClock((state) => ({
      ...state,
      stopwatch: step(state.stopwatch, Date.now()),
    }))
  const laps = splits(stopwatch.laps)
  const shortest = laps.length > 1 ? Math.min(...laps) : undefined
  const longest = laps.length > 1 ? Math.max(...laps) : undefined
  return (
    <section aria-label={say('stopwatch-panel.aria-label')} className="py-8">
      <p
        className="text-center text-6xl font-light tracking-tight tabular-nums sm:text-7xl"
        data-testid="stopwatch-time"
      >
        {formatDuration(shown, { hundredths: true })}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button disabled={running} onClick={() => change(startWatch)}>
          {say('stopwatch-panel.button')}
        </Button>
        <Button
          disabled={!running}
          variant="outline"
          onClick={() => change(pauseWatch)}
        >
          {say('stopwatch-panel.button-2')}
        </Button>
        <Button
          disabled={!running}
          variant="outline"
          onClick={() => change(lapWatch)}
        >
          {say('stopwatch-panel.button-3')}
        </Button>
        <Button
          disabled={running || shown === 0}
          variant="outline"
          onClick={() => change((watch) => resetWatch(watch))}
        >
          {say('stopwatch-panel.button-4')}
        </Button>
      </div>
      {laps.length > 0 && (
        <ol className="mx-auto mt-6 grid max-w-sm gap-1 text-sm tabular-nums">
          {laps
            .map((split, index) => (
              <li
                className="flex justify-between gap-4 border-b py-1.5"
                key={index}
              >
                <span>{say('stopwatch-panel.span', { value: index + 1 })}</span>
                <span>
                  {formatDuration(split, { hundredths: true })}
                  {split === shortest && (
                    <span className="ml-2 text-xs text-emerald-700">
                      {say('stopwatch-panel.span-2')}
                    </span>
                  )}
                  {split === longest && (
                    <span className="ml-2 text-xs text-destructive">
                      {say('stopwatch-panel.span-3')}
                    </span>
                  )}
                </span>
                <span className="text-muted-foreground">
                  {formatDuration(stopwatch.laps[index], { hundredths: true })}
                </span>
              </li>
            ))
            .reverse()}
        </ol>
      )}
    </section>
  )
}
