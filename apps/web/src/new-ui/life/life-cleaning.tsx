import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, Sparkles } from 'lucide-react'

import type { useCleaning } from '#/components/cleaning/use-cleaning'
import { cn } from '#/lib/utils'
import { Row, clock } from './life-row'

import { textOf } from '#/lib/text/text'
import newLifeText from '#/text/new-life.gen'

const say = textOf(newLifeText)

type Cleaning = ReturnType<typeof useCleaning>

/** Whether all of the day's chores are done, and when the last was. */
export function cleaningOf(cleaning: Cleaning, day: string) {
  const records = cleaning.records
  if (!records?.chores.length) return undefined
  const done = records.days.find((d) => d.day === day)?.done ?? {}
  const times = records.chores
    .map((chore) => done[chore.id])
    .filter((at): at is string => !!at)
  return {
    count: times.length,
    total: records.chores.length,
    doneAt:
      times.length === records.chores.length
        ? times.reduce((a, b) => (a > b ? a : b))
        : undefined,
  }
}

/**
 * 掃除: the chores of the cleaning records (the current page's), each
 * checked once done today. Its row is done once all of them are.
 */
export function CleaningRow({
  cleaning,
  day,
}: {
  cleaning: Cleaning
  day: string
}) {
  const records = cleaning.records
  const state = cleaningOf(cleaning, day)
  if (!records || !state) return null
  return (
    <Row
      label={say('cleaning')}
      doneAt={state.doneAt}
      state={
        state.doneAt
          ? undefined
          : say('cleaning-count', { count: state.count, total: state.total })
      }
      mark={<Sparkles aria-hidden="true" className="size-5" />}
    >
      <ChoreChecks cleaning={cleaning} day={day} label={say('cleaning-list')} />
      <Link
        to="/new/settings/life"
        className="px-2 text-n-sm text-n-accent hover:underline"
      >
        {say('cleaning-edit')}
      </Link>
    </Row>
  )
}

/**
 * The chores of `day`, each checked once done, and what the last change
 * said: 生活's row and the cleaning page both use it.
 */
export function ChoreChecks({
  cleaning,
  day,
  label,
}: {
  cleaning: Cleaning
  day: string
  label: string
}) {
  // The chore being saved: its box shows the change until it is read back.
  const [saving, setSaving] = useState<{ id: string; checked: boolean }>()
  const records = cleaning.records
  if (!records) return null
  const done = records.days.find((d) => d.day === day)?.done ?? {}
  const said = cleaning.error || cleaning.notice
  return (
    <>
      <ul aria-label={label} className="grid gap-1">
        {records.chores.map((chore) => {
          const at = done[chore.id]
          const checked = saving?.id === chore.id ? saving.checked : Boolean(at)
          return (
            <li key={chore.id}>
              <label
                className={cn(
                  'flex min-h-10 cursor-pointer items-center gap-3 rounded-xl px-2 text-n-sm hover:bg-n-surface has-[:disabled]:cursor-default has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-n-accent',
                )}
              >
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={checked}
                  disabled={cleaning.busy}
                  onChange={(event) => {
                    const next = event.target.checked
                    setSaving({ id: chore.id, checked: next })
                    void cleaning
                      .change(
                        (engine) =>
                          engine.mark({ day, choreId: chore.id, done: next }),
                        { failed: say('failed') },
                      )
                      .finally(() => setSaving(undefined))
                  }}
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-md border-2',
                    checked
                      ? 'border-n-ink bg-n-ink text-n-bg'
                      : 'border-n-line',
                  )}
                >
                  {checked && <Check className="size-3.5" strokeWidth={3} />}
                </span>
                <span className="flex-1">{chore.label}</span>
                {/* Kept in place, so the row does not shift. */}
                <span
                  className={cn('text-n-xs text-n-muted', !at && 'invisible')}
                >
                  {say('done-at', { clock: at ? clock(at) : '00:00' })}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      <p
        role={cleaning.error ? 'alert' : 'status'}
        className={cn(
          'min-h-5 px-2 text-n-sm',
          cleaning.error ? 'text-n-danger' : 'text-n-muted',
        )}
      >
        {said}
      </p>
    </>
  )
}
