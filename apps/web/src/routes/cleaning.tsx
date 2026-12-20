import { Link, createFileRoute } from '@tanstack/react-router'
import { Settings2 } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { ChoresOfDay } from '#/components/cleaning/chores-of-day'
import { useCleaning } from '#/components/cleaning/use-cleaning'
import { ChecksTable } from '#/components/day-checks/checks-table'
import { Loading } from '#/components/loading'
import { RecordMessages } from '#/components/records/record-messages'
import { SpaceGate } from '#/components/space-gate'
import { recentDays } from '#/lib/day-checks/recent-days'
import { dateValue } from '#/lib/sleep/moment-input'
import { sleepRoute } from '#/lib/sleep/sleep-route'

export const Route = createFileRoute('/cleaning')({
  component: GatedCleaning,
})

/** How many days the table shows. */
const DAYS_SHOWN = 14

function GatedCleaning() {
  // The cleaning is kept with the encrypted health records: the page opens
  // them first, asking for the password when the keys are closed.
  return (
    <SpaceGate route={sleepRoute} title="掃除" opening="掃除を開いています…">
      <Cleaning />
    </SpaceGate>
  )
}

/** Today, again every minute: a page left open moves on to the next day. */
function useToday() {
  const [today, setToday] = useState(() => dateValue(new Date()))
  useEffect(() => {
    const timer = setInterval(() => setToday(dateValue(new Date())), 60_000)
    return () => clearInterval(timer)
  }, [])
  return today
}

const dayText = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('ja-JP', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  })
}

function Cleaning() {
  const ids = useId()
  const cleaning = useCleaning()
  const { records, busy } = cleaning
  const today = useToday()
  // Today unless another day is chosen; a day to come is not taken.
  const [chosen, setChosen] = useState<string>()
  const day = chosen && chosen <= today ? chosen : today
  const done = records?.days.find((d) => d.day === day)?.done ?? {}
  const count = records?.chores.filter((c) => done[c.id]).length ?? 0
  return (
    <main className="mx-auto max-w-3xl px-5 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">掃除</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            済んだ掃除や洗濯に、1日ずつチェックを入れます。
          </p>
        </div>
        <Link
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          to="/settings/cleaning"
        >
          <Settings2 aria-hidden="true" className="size-4" />
          項目を変える
        </Link>
      </div>
      <RecordMessages error={cleaning.error} notice={cleaning.notice} />
      {records ? (
        <>
          <section className="mt-6" aria-labelledby={`${ids}-day`}>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id={`${ids}-day`} className="text-xl font-semibold">
                {dayText(day)}
                <span
                  className="ml-3 text-sm font-normal text-muted-foreground"
                  data-testid="cleaning-progress"
                >
                  {count} / {records.chores.length} 済み
                </span>
              </h2>
              <div className="grid gap-1.5">
                <label className="text-sm font-medium" htmlFor={`${ids}-date`}>
                  日付
                </label>
                <input
                  className={inputClassName.replace('w-full', 'w-40')}
                  id={`${ids}-date`}
                  max={today}
                  type="date"
                  value={day}
                  onChange={(event) =>
                    setChosen(event.target.value || undefined)
                  }
                />
              </div>
            </div>
            <ChoresOfDay
              busy={busy}
              chores={records.chores}
              done={done}
              onCheck={(choreId, checked) =>
                cleaning.change(
                  (engine) => engine.mark({ day, choreId, done: checked }),
                  { failed: '記録できませんでした。もう一度お試しください。' },
                )
              }
            />
          </section>
          <ChecksTable
            title="最近の掃除"
            columns={records.chores}
            rows={recentDays(today, DAYS_SHOWN).map((d) => {
              const checked = records.days.find((r) => r.day === d)?.done
              return {
                day: d,
                done: records.chores.map((c) => checked?.[c.id]),
              }
            })}
          />
        </>
      ) : (
        <Loading className="mt-6" />
      )}
    </main>
  )
}
