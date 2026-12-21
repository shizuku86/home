import { Check } from 'lucide-react'

import { textOf } from '#/lib/text/text'
import dayChecksText from '#/text/day-checks.gen'

const say = textOf(dayChecksText)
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

/**
 * The latest days of a checked list (the routine's mornings, the
 * cleaning's days): for each, how many were done, and when each was.
 */
export function ChecksTable({
  title,
  columns,
  rows,
}: {
  title: string
  columns: { id: string; label: string }[]
  /** The newest first; `done` holds when each column was done, in order. */
  rows: { day: string; done: (string | undefined)[] }[]
}) {
  return (
    <section className="mt-10" aria-label={title}>
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="mt-4 overflow-x-auto rounded-2xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                {say('checks-table.th')}
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                {say('checks-table.th-2')}
              </th>
              {columns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  className="px-3 py-2 font-medium whitespace-nowrap"
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ day, done }) => (
              <tr key={day} className="border-t">
                <th
                  scope="row"
                  className="px-3 py-2 text-left font-normal whitespace-nowrap"
                >
                  {dayText(day)}
                </th>
                <td className="px-3 py-2 whitespace-nowrap">
                  {done.filter(Boolean).length} / {columns.length}
                </td>
                {done.map((at, index) => (
                  <td
                    key={columns[index].id}
                    className="px-3 py-2 whitespace-nowrap"
                  >
                    {at ? (
                      <span className="inline-flex items-center gap-1 text-primary">
                        <Check aria-hidden="true" className="size-4" />
                        {clock(at)}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        <span aria-hidden="true">—</span>
                        <span className="sr-only">
                          {say('checks-table.span')}
                        </span>
                      </span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
