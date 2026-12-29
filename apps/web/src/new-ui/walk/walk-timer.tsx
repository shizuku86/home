import { lapClock } from '#/lib/clock/lap-clock'
import { LapTimer } from '../timer/lap-timer'
import type { Walks } from './use-walks'

import { textOf } from '#/lib/text/text'
import walkText from '#/text/walk.gen'

const say = textOf(walkText)

/** How long the walk has been, beside 散歩に出る and 帰ってきた. */
export function WalkTimer({ walks }: { walks: Walks }) {
  const { records, busy, now } = walks
  const out = records?.out
  return (
    <LapTimer
      label={say('time')}
      clock={out && lapClock(now - out.startedAt)}
      locked={walks.status === 'locked'}
      begin={{
        label: say('start'),
        enabled: !!records && !out && !busy,
        onPress: () => void walks.start(),
      }}
      end={{
        label: say('end'),
        enabled: !!out && !busy,
        onPress: () => {
          if (out) void walks.end(out.id)
        },
      }}
      error={walks.error}
    />
  )
}
