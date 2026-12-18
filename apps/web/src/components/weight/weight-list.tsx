import { useState } from 'react'

import { DeleteRecord } from '#/components/records/delete-record'
import { dayLabel } from '#/components/sleep-analysis/day-label'
import { Button } from '#/components/ui/button'
import type { WeightRecord } from '#/lib/weight/weight-types'
import { kgText } from '#/lib/weight/weight-values'

const shownAtOnce = 30

/** `+0.3 kg` / `−0.5 kg` / `±0.0 kg`: from the record before. */
function changeText(kg: number, before: number) {
  const diff = Math.round((kg - before) * 10) / 10
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '±'
  return `${sign}${Math.abs(diff).toFixed(1)} kg`
}

/** The records, the newest day first, each with the change since the last. */
export function WeightList({
  records,
  busy,
  onDelete,
}: {
  records: WeightRecord[]
  busy: boolean
  onDelete: (record: WeightRecord) => Promise<boolean>
}) {
  const [shown, setShown] = useState(shownAtOnce)
  if (!records.length)
    return (
      <p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
        記録はありません。
      </p>
    )
  return (
    <>
      <ul className="mt-4 divide-y rounded-2xl border">
        {records.slice(0, shown).map((record, index) => {
          const before =
            index + 1 < records.length ? records[index + 1] : undefined
          return (
            <li
              key={record.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3"
            >
              <span className="w-28 text-sm text-muted-foreground">
                {dayLabel(record.day)}
              </span>
              <span className="text-lg font-semibold tabular-nums">
                {kgText(record.kg)}
              </span>
              <span className="flex-1 text-sm text-muted-foreground tabular-nums">
                {before && changeText(record.kg, before.kg)}
              </span>
              <DeleteRecord
                busy={busy}
                name={`${dayLabel(record.day)}の体重`}
                onDelete={() => onDelete(record)}
              />
            </li>
          )
        })}
      </ul>
      {records.length > shown && (
        <Button
          className="mt-4"
          variant="outline"
          onClick={() => setShown((n) => n + shownAtOnce)}
        >
          さらに{shownAtOnce}件を表示
        </Button>
      )}
    </>
  )
}
