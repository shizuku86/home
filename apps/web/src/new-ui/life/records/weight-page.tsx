import { useMemo, useState } from 'react'
import { Trash2 } from 'lucide-react'

import { dayLabel } from '#/components/sleep-analysis/day-label'
import { useWeights } from '#/components/weight/use-weights'
import { dateValue } from '#/lib/sleep/moment-input'
import { weightPeriod } from '#/lib/weight/weight-period'
import type { WeightRecord } from '#/lib/weight/weight-types'
import { kgOf, kgText, roundKg } from '#/lib/weight/weight-values'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../../new-button-look'
import { NewChoice } from '../../new-choice'
import { NewDialog } from '../../new-dialog'
import { newFieldLook } from '../../new-field-look'
import { NewWeightChart } from './weight-chart'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)
const shownAtOnce = 30

type Period = '30' | '90' | '365'

/** `+0.30 kg` / `−0.55 kg` / `±0.00 kg`. */
const signed = (diff: number) =>
  `${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${kgText(Math.abs(roundKg(diff)))}`

/**
 * 体重 (試作, docs/new-ui.md): a day's weight recorded (today unless
 * another day is chosen; a day already recorded is written over), how it
 * moved over a period, and every record, deleted after asking.
 */
export function WeightPage() {
  const weights = useWeights()
  const { records, busy } = weights
  const [deleting, setDeleting] = useState<WeightRecord>()
  return (
    <div>
      <Section title={say('weight.record')}>
        {records && (
          <RecordForm
            records={records}
            busy={busy}
            onSave={(day, kg) =>
              weights.change((w) => w.record({ day, kg }), {
                done: say('weight.saved', { kg: kgText(kg) }),
                failed: say('weight.save-failed'),
              })
            }
          />
        )}
        <p
          role={weights.error ? 'alert' : 'status'}
          className={cn(
            'mt-2 min-h-5 text-n-sm',
            weights.error ? 'text-n-danger' : 'text-n-muted',
          )}
        >
          {weights.error || weights.notice}
        </p>
      </Section>
      {records && <Trend records={records} />}
      <Section title={say('weight.list')}>
        {records && (
          <WeightList records={records} busy={busy} onDelete={setDeleting} />
        )}
      </Section>
      {deleting && (
        <NewDialog
          title={say('weight.delete-title', { day: dayLabel(deleting.day) })}
          closable={!busy}
          onClose={() => setDeleting(undefined)}
          footer={
            <button
              type="button"
              disabled={busy}
              className={newButtonLook(
                'primary',
                'h-9 bg-n-danger px-4 text-n-sm hover:bg-n-danger',
              )}
              onClick={() =>
                void weights
                  .change((w) => w.remove(deleting), {
                    done: say('weight.deleted'),
                    failed: say('weight.delete-failed'),
                  })
                  .then((done) => {
                    if (done) setDeleting(undefined)
                  })
              }
            >
              {busy ? say('weight.deleting') : say('weight.delete-confirm')}
            </button>
          }
        >
          <p className="text-n-sm">
            {say('weight.delete-body', { kg: kgText(deleting.kg) })}
          </p>
          {weights.error && (
            <p role="alert" className="mt-2 text-n-sm text-n-danger">
              {weights.error}
            </p>
          )}
        </NewDialog>
      )}
    </div>
  )
}

function Section({
  title,
  end,
  children,
}: {
  title: string
  end?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <section aria-label={title} className="border-b border-n-line px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-n-lg font-bold">{title}</h2>
        {end}
      </div>
      {children}
    </section>
  )
}

/** A day (today unless chosen) and its weight. */
function RecordForm({
  records,
  busy,
  onSave,
}: {
  records: WeightRecord[]
  busy: boolean
  onSave: (day: string, kg: number) => Promise<boolean>
}) {
  const today = dateValue(new Date())
  const [day, setDay] = useState(today)
  const [kg, setKg] = useState('')
  const [error, setError] = useState('')
  const recorded = records.find((r) => r.day === day)
  return (
    <form
      noValidate
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault()
        const value = kgOf(kg)
        if (!day) return setError(say('weight.no-day'))
        if (day > dateValue(new Date())) return setError(say('weight.future'))
        if (value === undefined) return setError(say('weight.bad-kg'))
        setError('')
        void onSave(day, value).then((saved) => {
          if (saved) setKg('')
        })
      }}
    >
      <fieldset disabled={busy} className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1">
          <span className="text-n-xs font-bold text-n-muted">
            {say('weight.day')}
          </span>
          <input
            type="date"
            max={today}
            value={day}
            className={cn(newFieldLook, 'h-10 w-40 text-n-sm')}
            onChange={(event) => setDay(event.target.value)}
          />
        </label>
        <label className="grid gap-1">
          <span className="text-n-xs font-bold text-n-muted">
            {say('weight.kg')}
          </span>
          <input
            type="number"
            inputMode="decimal"
            min={1}
            max={500}
            step={0.01}
            value={kg}
            className={cn(newFieldLook, 'h-10 w-32 text-n-sm')}
            onChange={(event) => setKg(event.target.value)}
          />
        </label>
        <button
          type="submit"
          className={newButtonLook('primary', 'h-10 px-5 text-n-sm')}
        >
          {busy ? say('weight.saving') : say('weight.save')}
        </button>
      </fieldset>
      {/* Kept in place, so nothing below moves. */}
      <p className="mt-1 min-h-5 text-n-xs text-n-muted">
        {recorded && say('weight.recorded', { kg: kgText(recorded.kg) })}
      </p>
      {error && (
        <p role="alert" className="text-n-sm text-n-danger">
          {error}
        </p>
      )}
    </form>
  )
}

/** The period's latest, change, average and count, and the line. */
function Trend({ records }: { records: WeightRecord[] }) {
  const [period, setPeriod] = useState<Period>('30')
  const shown = useMemo(
    () => weightPeriod(records, Number(period), dateValue(new Date())),
    [records, period],
  )
  const tiles = [
    [say('weight.latest'), shown.latest ? kgText(shown.latest.kg) : '—'],
    [say('weight.change'), shown.change === null ? '—' : signed(shown.change)],
    [
      say('weight.average'),
      shown.average === null ? '—' : kgText(shown.average),
    ],
    [
      say('weight.days'),
      say('weight.days-value', { count: shown.records.length }),
    ],
  ] as const
  return (
    <Section
      title={say('weight.trend')}
      end={
        <NewChoice<Period>
          legend={say('weight.period')}
          legendHidden
          options={(['30', '90', '365'] as const).map((value) => ({
            value,
            label: say(`weight.period-${value}`),
          }))}
          value={period}
          onChange={setPeriod}
        />
      }
    >
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div
            key={label}
            className="rounded-xl border border-n-line px-3 py-2"
          >
            <dt className="text-n-xs text-n-muted">{label}</dt>
            <dd className="mt-0.5 text-n-lg font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {shown.records.length ? (
        <NewWeightChart
          records={shown.records}
          from={shown.from}
          to={shown.to}
        />
      ) : (
        <p className="mt-3 rounded-xl border border-dashed border-n-line px-4 py-8 text-center text-n-sm text-n-muted">
          {say('weight.none-in-period')}
        </p>
      )}
    </Section>
  )
}

/** The records, the newest first, each with the change since the last. */
function WeightList({
  records,
  busy,
  onDelete,
}: {
  records: WeightRecord[]
  busy: boolean
  onDelete: (record: WeightRecord) => void
}) {
  const [shown, setShown] = useState(shownAtOnce)
  if (!records.length)
    return <p className="mt-3 text-n-sm text-n-muted">{say('weight.empty')}</p>
  return (
    <>
      <ul aria-label={say('weight.list')} className="mt-2">
        {records.slice(0, shown).map((record, index) => {
          const before =
            index + 1 < records.length ? records[index + 1] : undefined
          return (
            <li
              key={record.id}
              aria-label={dayLabel(record.day)}
              className="flex items-center gap-4 border-b border-n-line py-2 last:border-b-0"
            >
              <span className="w-28 text-n-sm text-n-muted">
                {dayLabel(record.day)}
              </span>
              <span className="font-bold tabular-nums">
                {kgText(record.kg)}
              </span>
              <span className="flex-1 text-n-sm text-n-muted tabular-nums">
                {before && signed(record.kg - before.kg)}
              </span>
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={say('weight.delete')}
                title={say('weight.delete')}
                disabled={busy}
                className="inline-flex size-8 items-center justify-center rounded-full text-n-muted hover:bg-n-surface hover:text-n-danger focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-50"
                onClick={() => onDelete(record)}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </li>
          )
        })}
      </ul>
      {records.length > shown && (
        <button
          type="button"
          className={newButtonLook('secondary', 'mt-3 h-9 px-4 text-n-sm')}
          onClick={() => setShown((n) => n + shownAtOnce)}
        >
          {say('weight.more', { count: shownAtOnce })}
        </button>
      )}
    </>
  )
}
