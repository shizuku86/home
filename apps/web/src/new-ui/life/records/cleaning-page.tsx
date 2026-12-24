import { useEffect, useId, useState } from 'react'
import { Check } from 'lucide-react'

import { useCleaning } from '#/components/cleaning/use-cleaning'
import { useSleepSettings } from '#/components/sleep-settings/use-sleep-settings'
import { authClient } from '#/lib/auth-client'
import { recentDays } from '#/lib/day-checks/recent-days'
import { morningOf } from '#/lib/routine/routine-morning'
import { cn } from '#/lib/utils'
import { ChoreChecks } from '../life-cleaning'
import { clock } from '../life-row'
import { newFieldLook } from '../../new-field-look'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/** How many days the table shows. */
const DAYS_SHOWN = 14

const dayText = (day: string, weekday: 'short' | undefined = 'short') => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('ja-JP', {
    month: 'numeric',
    day: 'numeric',
    weekday,
  })
}

/** Now, again every minute: a page left open moves on to the next day. */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

/**
 * 掃除 (docs/new-ui.md): the chores of a day, today unless another past
 * day is chosen, and the last two weeks as a table. The day starts at the
 * sleep settings' hour, as 生活 does.
 */
export function CleaningPage() {
  const user = authClient.useSession().data?.user.id
  return user ? <Cleaning key={user} user={user} /> : null
}

function Cleaning({ user }: { user: string }) {
  const ids = useId()
  const cleaning = useCleaning()
  // Only the hour the day starts at: the sleep settings, read alone.
  const sleepSettings = useSleepSettings(user)
  const now = useNow()
  const records = cleaning.records
  const dayStartHour = sleepSettings.settings?.dayStartHour
  const today =
    dayStartHour === undefined ? undefined : morningOf(now, dayStartHour)
  // Today unless another day is chosen; a day to come is not taken.
  const [chosen, setChosen] = useState<string>()
  if (!records || !today) {
    const failed =
      cleaning.error ||
      (sleepSettings.message?.error ? sleepSettings.message.text : undefined)
    return failed ? (
      <p role="alert" className="px-4 py-12 text-center text-n-danger">
        {failed}
      </p>
    ) : (
      <p role="status" className="px-4 py-12 text-center text-n-muted">
        {say('cleaning.opening')}
      </p>
    )
  }
  const day = chosen && chosen <= today ? chosen : today
  const done = records.days.find((d) => d.day === day)?.done ?? {}
  const count = records.chores.filter((c) => done[c.id]).length
  return (
    <>
      <section aria-labelledby={`${ids}-day`} className="px-4 py-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id={`${ids}-day`} className="text-n-lg font-bold">
            {dayText(day)}{' '}
            <span
              data-testid="cleaning-progress"
              className="text-n-sm font-normal text-n-muted"
            >
              {say('cleaning.progress', {
                count,
                total: records.chores.length,
              })}
            </span>
          </h2>
          <label className="grid gap-1 text-n-xs font-bold text-n-muted">
            {say('cleaning.day')}
            <input
              type="date"
              className={cn(newFieldLook, 'w-40')}
              max={today}
              value={day}
              onChange={(event) => setChosen(event.target.value || undefined)}
            />
          </label>
        </div>
        <div className="mt-3">
          <ChoreChecks
            cleaning={cleaning}
            day={day}
            label={say('cleaning.list', { day: dayText(day) })}
          />
        </div>
      </section>
      <section
        aria-label={say('cleaning.table')}
        className="border-t border-n-line px-4 py-4"
      >
        <h2 className="text-n-lg font-bold">{say('cleaning.table')}</h2>
        <div
          data-no-swipe
          className="relative mt-3 w-0 min-w-full overflow-x-auto rounded-md border border-n-line"
        >
          <table className="w-full text-n-sm tabular-nums">
            <thead className="bg-n-surface text-left text-n-xs text-n-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-bold">
                  {say('cleaning.th-day')}
                </th>
                <th scope="col" className="px-3 py-2 font-bold">
                  {say('cleaning.th-done')}
                </th>
                {records.chores.map((chore) => (
                  <th
                    key={chore.id}
                    scope="col"
                    className="px-3 py-2 font-bold whitespace-nowrap"
                  >
                    {chore.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recentDays(today, DAYS_SHOWN).map((row) => {
                const checked = records.days.find((r) => r.day === row)?.done
                const times = records.chores.map((c) => checked?.[c.id])
                return (
                  <tr key={row} className="border-t border-n-line">
                    <th
                      scope="row"
                      className="px-3 py-2 text-left font-normal whitespace-nowrap"
                    >
                      <button
                        type="button"
                        className={cn(
                          'rounded text-left hover:underline focus-visible:outline-2 focus-visible:outline-n-accent',
                          row === day && 'font-bold',
                        )}
                        aria-label={say('cleaning.choose', {
                          day: dayText(row),
                        })}
                        onClick={() => setChosen(row)}
                      >
                        {dayText(row)}
                      </button>
                    </th>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {times.filter(Boolean).length} / {times.length}
                    </td>
                    {times.map((at, index) => (
                      <td
                        key={records.chores[index].id}
                        className="px-3 py-2 whitespace-nowrap"
                      >
                        {at ? (
                          <span className="inline-flex items-center gap-1">
                            <Check aria-hidden="true" className="size-4" />
                            {clock(at)}
                          </span>
                        ) : (
                          <span className="text-n-muted">
                            <span aria-hidden="true">—</span>
                            <span className="sr-only">
                              {say('cleaning.not-done')}
                            </span>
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
    </>
  )
}
