import { Check } from 'lucide-react'

import { morningSteps, recentMornings } from '#/lib/routine/routine-morning'
import type { MorningRecords } from '#/lib/routine/routine-morning'

/** How many mornings the table shows. */
const MORNINGS_SHOWN = 14

const dayText = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('ja-JP', {
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  })
}

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
  })

/** The latest mornings: which steps were done, and when. */
export function RoutineHistory({
  today,
  records,
}: {
  today: string
  records: MorningRecords
}) {
  const mornings = recentMornings(today, MORNINGS_SHOWN)
  return (
    <section className="mt-10" aria-labelledby="routine-history">
      <h2 id="routine-history" className="text-xl font-semibold">
        最近の朝
      </h2>
      <div className="mt-4 overflow-x-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                日
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                済んだ数
              </th>
              {records.steps.map((step) => (
                <th
                  key={step.id}
                  scope="col"
                  className="px-3 py-2 font-medium whitespace-nowrap"
                >
                  {step.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {mornings.map((day) => {
              const states = morningSteps(day, records)
              const done = states.filter((s) => s.doneAt).length
              return (
                <tr key={day} className="border-t">
                  <th
                    scope="row"
                    className="px-3 py-2 text-left font-normal whitespace-nowrap"
                  >
                    {dayText(day)}
                  </th>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {done} / {states.length}
                  </td>
                  {states.map(({ step, doneAt }) => (
                    <td key={step.id} className="px-3 py-2 whitespace-nowrap">
                      {doneAt ? (
                        <span className="inline-flex items-center gap-1 text-primary">
                          <Check aria-hidden="true" className="size-4" />
                          {clock(doneAt)}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          <span aria-hidden="true">—</span>
                          <span className="sr-only">まだ</span>
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
