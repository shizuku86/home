import { useMemo, useState } from 'react'

import { SegmentedControl } from '#/components/ui/segmented-control'
import { dateValue } from '#/lib/sleep/moment-input'
import { weightPeriod } from '#/lib/weight/weight-period'
import type { WeightRecord } from '#/lib/weight/weight-types'
import { kgText } from '#/lib/weight/weight-values'
import { WeightChart } from './weight-chart'

import { textOf } from '#/lib/text/text'
import weightText from '#/text/weight.gen'

const say = textOf(weightText)
const periods = [
  {
    value: '30',
    get label() {
      return say('weight-analysis.label')
    },
  },
  {
    value: '90',
    get label() {
      return say('weight-analysis.label-2')
    },
  },
  {
    value: '365',
    get label() {
      return say('weight-analysis.label-3')
    },
  },
] as const
type Period = (typeof periods)[number]['value']

/** The period's latest weight, its change and average, and the line. */
export function WeightAnalysis({ records }: { records: WeightRecord[] }) {
  const [period, setPeriod] = useState<Period>('30')
  const shown = useMemo(
    () => weightPeriod(records, Number(period), dateValue(new Date())),
    [records, period],
  )
  const tiles = [
    {
      label: say('weight-analysis.label-4'),
      value: shown.latest ? kgText(shown.latest.kg) : '—',
    },
    {
      label: say('weight-analysis.label-5'),
      value:
        shown.change === null
          ? '—'
          : `${shown.change > 0 ? '+' : shown.change < 0 ? '−' : '±'}${kgText(Math.abs(shown.change))}`,
    },
    {
      label: say('weight-analysis.label-6'),
      value: shown.average === null ? '—' : kgText(shown.average),
    },
    {
      label: say('weight-analysis.label-7'),
      value: say('weight-analysis.value', { length: shown.records.length }),
    },
  ]
  return (
    <section aria-labelledby="weight-analysis" className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="weight-analysis" className="text-xl font-semibold">
          {say('weight-analysis.h2')}
        </h2>
        <SegmentedControl
          label={say('weight-analysis.label-8')}
          labelHidden
          options={periods}
          value={period}
          onChange={setPeriod}
        />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-2xl border p-4">
            <dt className="text-xs text-muted-foreground">{tile.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">
              {tile.value}
            </dd>
          </div>
        ))}
      </dl>
      {shown.records.length ? (
        <WeightChart from={shown.from} records={shown.records} to={shown.to} />
      ) : (
        <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {say('weight-analysis.p')}
        </p>
      )}
    </section>
  )
}
