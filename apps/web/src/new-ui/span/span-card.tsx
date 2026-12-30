import { totalMinutes } from '#/lib/span/spans'
import { TimerCard } from '../timer/timer-card'
import type { Spans } from './use-spans'
import { SpanTimer } from './span-timer'
import { lengthText } from './span-words'

/** 散歩 or 読書 in the home's right column. */
export function SpanCard({ spans }: { spans: Spans }) {
  const { say } = spans
  return (
    <TimerCard
      title={say('title')}
      today={
        spans.records &&
        say('today', {
          time: lengthText(say, totalMinutes(spans.records.today)),
        })
      }
    >
      <SpanTimer spans={spans} />
    </TimerCard>
  )
}
