import { useState } from 'react'

import type { Chore } from '#/lib/cleaning/cleaning-types'

import { textOf } from '#/lib/text/text'
import cleaningText from '#/text/cleaning.gen'

const say = textOf(cleaningText)
const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
  })

/** The chores of one day, each checked once done. */
export function ChoresOfDay({
  chores,
  done,
  busy,
  onCheck,
}: {
  chores: Chore[]
  /** When each chore was done (ISO), by chore ID. */
  done: Record<string, string>
  busy: boolean
  /** Saves the check: true once saved. */
  onCheck: (choreId: string, checked: boolean) => Promise<boolean>
}) {
  // The chore being saved: its box shows the change until it is read back.
  const [saving, setSaving] = useState<{ id: string; checked: boolean }>()
  return (
    <ul
      className="mt-4 grid gap-2"
      aria-label={say('chores-of-day.aria-label')}
    >
      {chores.map((chore) => {
        const at = done[chore.id]
        const checked = saving?.id === chore.id ? saving.checked : Boolean(at)
        return (
          <li key={chore.id}>
            <label className="flex min-h-12 items-center gap-3 rounded-2xl border px-4 py-2 text-sm font-medium has-checked:border-primary/50 has-checked:bg-primary/5">
              <input
                checked={checked}
                className="size-5"
                disabled={busy}
                type="checkbox"
                onChange={(event) => {
                  const next = event.target.checked
                  setSaving({ id: chore.id, checked: next })
                  void onCheck(chore.id, next).finally(() =>
                    setSaving(undefined),
                  )
                }}
              />
              <span className="flex-1">{chore.label}</span>
              {/* Kept in place, so the row does not shift. */}
              <span
                className={`text-xs font-normal text-muted-foreground ${at ? '' : 'invisible'}`}
              >
                {at
                  ? say('chores-of-day.span', { clock: clock(at) })
                  : say('chores-of-day.span-2')}
              </span>
            </label>
          </li>
        )
      })}
    </ul>
  )
}
