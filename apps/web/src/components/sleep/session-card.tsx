import { Button } from '#/components/ui/button'
import { DeleteRecord } from '#/components/records/delete-record'
import { timeValue } from '#/lib/sleep/moment-input'
import { hoursText } from '#/lib/sleep/nights'
import type { SleepRecord } from '#/lib/sleep/sleep-types'

const weekdays = ['日', '月', '火', '水', '木', '金', '土']
const when = (value: string) => {
  const date = new Date(value)
  return `${date.getMonth() + 1}/${date.getDate()}（${weekdays[date.getDay()]}）${timeValue(date)}`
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
        ? `睡眠中・${hoursText((Date.now() - Date.parse(sleptAt)) / 3_600_000)}`
        : sleptAt
          ? 'おはようが未記録'
          : 'おやすみが未記録'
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
          <span className="sr-only">おやすみ </span>
          {sleptAt ? <time dateTime={sleptAt}>{when(sleptAt)}</time> : '—'}
        </span>
        <span aria-hidden="true">→</span>
        <span>
          <span className="sr-only">おはよう </span>
          {wokeAt ? (
            <time dateTime={wokeAt}>{when(wokeAt)}</time>
          ) : sleeping ? (
            '睡眠中'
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
          <span className="sr-only">{label}の睡眠は</span>昼寝
        </span>
      </label>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={busy}
          aria-label={`${label}の睡眠記録を編集`}
          onClick={onEdit}
        >
          編集
        </Button>
        {onJoin && (
          <Button variant="outline" disabled={busy} onClick={onJoin}>
            前の就寝とまとめる
          </Button>
        )}
        <DeleteRecord
          busy={busy}
          name={`${label}の睡眠記録`}
          onDelete={onDelete}
        />
      </div>
    </article>
  )
}
