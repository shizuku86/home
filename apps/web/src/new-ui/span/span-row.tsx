import type { LucideIcon } from 'lucide-react'

import { totalMinutes } from '#/lib/span/spans'
import { Row } from '../life/life-row'
import type { Spans } from './use-spans'
import { SpanList } from './span-list'
import { SpanTimer } from './span-timer'
import { lengthText } from './span-words'

/** 散歩 or 読書 on 生活: the timer, and the day's, each corrected here. */
export function SpanRow({
  spans,
  icon: Icon,
  children,
}: {
  spans: Spans
  icon: LucideIcon
  /** The way to those of other days. */
  children: React.ReactNode
}) {
  const { say } = spans
  const { records } = spans
  return (
    <Row
      label={say('title')}
      doneAt={undefined}
      state={
        records
          ? say('today', { time: lengthText(say, totalMinutes(records.today)) })
          : ''
      }
      mark={<Icon aria-hidden="true" className="size-5" />}
    >
      <SpanTimer spans={spans} />
      {records && records.today.length > 0 && (
        <div className="mt-3">
          <SpanList
            label={say('today-list')}
            spans={spans}
            shown={records.today}
          />
        </div>
      )}
      {children}
    </Row>
  )
}
