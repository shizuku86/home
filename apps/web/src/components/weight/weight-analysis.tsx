import { useMemo, useState } from 'react'

import { SegmentedControl } from '#/components/ui/segmented-control'
import { dateValue } from '#/lib/sleep/moment-input'
import { weightPeriod } from '#/lib/weight/weight-period'
import type { WeightRecord } from '#/lib/weight/weight-types'
import { kgText } from '#/lib/weight/weight-values'
import { WeightChart } from './weight-chart'

const periods = [
  { value: '30', label: '30日' },
  { value: '90', label: '90日' },
  { value: '365', label: '1年' },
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
    { label: '最新', value: shown.latest ? kgText(shown.latest.kg) : '—' },
    {
      label: 'この期間の変化',
      value:
        shown.change === null
          ? '—'
          : `${shown.change > 0 ? '+' : shown.change < 0 ? '−' : '±'}${kgText(Math.abs(shown.change))}`,
    },
    {
      label: 'この期間の平均',
      value: shown.average === null ? '—' : kgText(shown.average),
    },
    { label: '記録した日', value: `${shown.records.length}日` },
  ]
  return (
    <section aria-labelledby="weight-analysis" className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="weight-analysis" className="text-xl font-semibold">
          体重の移り変わり
        </h2>
        <SegmentedControl
          label="期間"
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
          この期間に記録はありません。
        </p>
      )}
    </section>
  )
}
