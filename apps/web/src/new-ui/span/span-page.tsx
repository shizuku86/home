import { useState } from 'react'

import { spanPeriod } from '#/lib/span/spans'
import { newButtonLook } from '../new-button-look'
import { NewChoice } from '../new-choice'
import type { Spans } from './use-spans'
import { SpanDialog } from './span-dialog'
import { SpanList } from './span-list'
import { SpanTimer } from './span-timer'
import { lengthText } from './span-words'

const shownAtOnce = 30
type Period = '7' | '30'

/**
 * 散歩 or 読書: the timer, what a period comes to, and every one, corrected or
 * deleted; one not timed is added.
 */
export function SpanPage({ spans }: { spans: Spans }) {
  const { say } = spans
  const { records } = spans
  const [period, setPeriod] = useState<Period>('7')
  const [adding, setAdding] = useState(false)
  const [shown, setShown] = useState(shownAtOnce)
  const sum =
    records &&
    spanPeriod(records.spans, Number(period), records.day, records.dayStartHour)
  return (
    <div>
      <div className="border-b border-n-line px-4 py-4">
        <SpanTimer spans={spans} />
        <p role="status" className="mt-2 min-h-5 text-n-sm text-n-muted">
          {spans.notice}
        </p>
      </div>
      <section
        aria-label={say('period-title')}
        className="border-b border-n-line px-4 py-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-n-lg font-bold">{say('period-title')}</h2>
          <NewChoice<Period>
            legend={say('period')}
            legendHidden
            options={(['7', '30'] as const).map((value) => ({
              value,
              label: say(`period-${value}`),
            }))}
            value={period}
            onChange={setPeriod}
          />
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2">
          {(
            [
              [say('total'), sum && lengthText(say, sum.minutes)],
              [say('count'), sum && say('count-value', { count: sum.count })],
              [say('days'), sum && say('days-value', { count: sum.days })],
            ] as const
          ).map(([name, value]) => (
            <div
              key={name}
              className="rounded-xl border border-n-line px-3 py-2"
            >
              <dt className="text-n-xs text-n-muted">{name}</dt>
              <dd className="mt-0.5 text-n-lg font-bold tabular-nums">
                {value ?? '—'}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-label={say('list')} className="px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-n-lg font-bold">{say('list')}</h2>
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={!records}
            className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
            onClick={() => setAdding(true)}
          >
            {say('form.add')}
          </button>
        </div>
        {records && !records.spans.length && (
          <p className="mt-3 text-n-sm text-n-muted">{say('empty')}</p>
        )}
        {records && records.spans.length > 0 && (
          <div className="mt-2">
            <SpanList
              label={say('list')}
              spans={spans}
              shown={records.spans.slice(0, shown)}
              withDay
            />
          </div>
        )}
        {records && records.spans.length > shown && (
          <button
            type="button"
            className={newButtonLook('secondary', 'mt-3 h-9 px-4 text-n-sm')}
            onClick={() => setShown((n) => n + shownAtOnce)}
          >
            {say('more', { count: shownAtOnce })}
          </button>
        )}
      </section>
      {adding && <SpanDialog spans={spans} onClose={() => setAdding(false)} />}
    </div>
  )
}
