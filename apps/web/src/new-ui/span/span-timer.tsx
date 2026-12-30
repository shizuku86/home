import { lapClock } from '#/lib/clock/lap-clock'
import { LapTimer } from '../timer/lap-timer'
import type { Spans } from './use-spans'

/** How long it has gone on, beside the buttons that begin and end it. */
export function SpanTimer({ spans }: { spans: Spans }) {
  const { say, records, busy, now } = spans
  const out = records?.out
  return (
    <div>
      <LapTimer
        label={say('time')}
        clock={out && lapClock(now - out.startedAt)}
        locked={spans.status === 'locked'}
        begin={{
          label: say('start'),
          enabled: !!records && !out && !busy,
          onPress: () => void spans.start(),
        }}
        end={{
          label: say('end'),
          enabled: !!out && !busy,
          onPress: () => {
            if (out) void spans.end(out)
          },
        }}
        error={spans.error}
      />
      {spans.note && spans.status !== 'locked' && (
        <p className="mt-3 text-n-xs text-n-muted">{spans.note}</p>
      )}
    </div>
  )
}
