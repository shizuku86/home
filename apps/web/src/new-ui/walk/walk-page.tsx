import { useState } from 'react'

import { walkPeriod } from '#/lib/walk/walks'
import { newButtonLook } from '../new-button-look'
import { NewChoice } from '../new-choice'
import { useWalks } from './use-walks'
import { WalkDialog } from './walk-dialog'
import { WalkList } from './walk-list'
import { WalkTimer } from './walk-timer'
import { lengthText } from './walk-words'

import { textOf } from '#/lib/text/text'
import walkText from '#/text/walk.gen'

const say = textOf(walkText)

const shownAtOnce = 30
type Period = '7' | '30'

/**
 * 散歩: the timer, what a period comes to, and every walk, corrected or
 * deleted; one not timed is added.
 */
export function WalkPage() {
  const walks = useWalks()
  const { records } = walks
  const [period, setPeriod] = useState<Period>('7')
  const [adding, setAdding] = useState(false)
  const [shown, setShown] = useState(shownAtOnce)
  const sum =
    records &&
    walkPeriod(records.walks, Number(period), records.day, records.dayStartHour)
  return (
    <div>
      <div className="border-b border-n-line px-4 py-4">
        <WalkTimer walks={walks} />
        <p role="status" className="mt-2 min-h-5 text-n-sm text-n-muted">
          {walks.notice}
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
              [say('total'), sum && lengthText(sum.minutes)],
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
        {records && !records.walks.length && (
          <p className="mt-3 text-n-sm text-n-muted">{say('empty')}</p>
        )}
        {records && records.walks.length > 0 && (
          <div className="mt-2">
            <WalkList
              label={say('list')}
              walks={walks}
              shown={records.walks.slice(0, shown)}
              withDay
            />
          </div>
        )}
        {records && records.walks.length > shown && (
          <button
            type="button"
            className={newButtonLook('secondary', 'mt-3 h-9 px-4 text-n-sm')}
            onClick={() => setShown((n) => n + shownAtOnce)}
          >
            {say('more', { count: shownAtOnce })}
          </button>
        )}
      </section>
      {adding && <WalkDialog walks={walks} onClose={() => setAdding(false)} />}
    </div>
  )
}
