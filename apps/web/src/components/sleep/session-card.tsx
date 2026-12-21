import { Button } from '#/components/ui/button'
import { DeleteRecord } from '#/components/records/delete-record'
import { timeValue } from '#/lib/sleep/moment-input'
import { hoursText } from '#/lib/sleep/nights'
import type { SleepRecord } from '#/lib/sleep/sleep-types'

import { textOf } from '#/lib/text/text'
import { weekdayNames } from '#/lib/text/weekday-names'
import sleepText from '#/text/sleep.gen'

const say = textOf(sleepText)
const weekdays = weekdayNames
const when = (value: string) => {
  const date = new Date(value)
  return say('session-card.message', {
    value: date.getMonth() + 1,
    getDate: date.getDate(),
    value2: weekdays()[date.getDay()],
    timeValue: timeValue(date),
  })
}

/**
 * One sleep, its length first: it starts with おやすみ and ends with
 * おはよう. A sleep still going shows how long it has lasted so far.
 * Whether it was a nap is a checkbox that follows the saved record.
 */
export function SessionCard({
  record,
  latest,
  busy,
  onEdit,
  onJoin,
  onNap,
  onDelete,
}: {
  record: SleepRecord
  latest: boolean
  busy: boolean
  onEdit: () => void
  onJoin?: () => void
  onNap: (nap: boolean) => void
  onDelete: () => Promise<boolean>
}) {
  const { sleptAt, wokeAt } = record
  const sleeping =
    latest &&
    !!sleptAt &&
    !wokeAt &&
    Date.now() - Date.parse(sleptAt) < 24 * 3_600_000 &&
    Date.parse(sleptAt) <= Date.now()
  const headline =
    sleptAt && wokeAt
      ? hoursText((Date.parse(wokeAt) - Date.parse(sleptAt)) / 3_600_000)
      : sleeping
        ? say('session-card.headline', {
            hoursText: hoursText(
              (Date.now() - Date.parse(sleptAt)) / 3_600_000,
            ),
          })
        : sleptAt
          ? say('session-card.headline-2')
          : say('session-card.headline-3')
  const label = when((sleptAt ?? wokeAt)!)
  return (
    <article className="min-w-0 rounded-2xl border p-5">
      <p
        className={`text-2xl font-semibold tabular-nums ${
          sleptAt && wokeAt ? '' : 'text-muted-foreground'
        }`}
      >
        {headline}
      </p>
      <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
        <span>
          <span className="sr-only">{say('session-card.span')} </span>
          {sleptAt ? <time dateTime={sleptAt}>{when(sleptAt)}</time> : '—'}
        </span>
        <span aria-hidden="true">→</span>
        <span>
          <span className="sr-only">{say('session-card.span-2')} </span>
          {wokeAt ? (
            <time dateTime={wokeAt}>{when(wokeAt)}</time>
          ) : sleeping ? (
            say('session-card.span-3')
          ) : (
            '—'
          )}
        </span>
      </p>
      <label className="mt-3 inline-flex items-center gap-2 text-sm">
        <input
          checked={record.nap === true}
          className="size-4"
          disabled={busy}
          type="checkbox"
          onChange={(event) => onNap(event.target.checked)}
        />
        <span>
          <span className="sr-only">
            {label}
            {say('session-card.span-4')}
          </span>
          {say('session-card.span-5')}
        </span>
      </label>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={busy}
          aria-label={say('session-card.aria-label', { label })}
          onClick={onEdit}
        >
          {say('session-card.button')}
        </Button>
        {onJoin && (
          <Button variant="outline" disabled={busy} onClick={onJoin}>
            {say('session-card.button-2')}
          </Button>
        )}
        <DeleteRecord
          busy={busy}
          name={say('session-card.name', { label })}
          onDelete={onDelete}
        />
      </div>
    </article>
  )
}
