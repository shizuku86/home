// Checks kept one item a day: which items of a list were done that day,
// and when. The morning routine's mornings and the cleaning's days.

import { isoOf, nextUpdated } from '../sealed-records/record-times'
import type { SealedStore } from '../sealed-records/sealed-store'
import { dayOf } from '../weight/weight-values'
import { DayChecksEntries } from './day-checks-entries'
import type { DayChecks, StoredDayChecks } from './day-checks-types'

import { textOf } from '../text/text'
import dayChecksText from '../../text/day-checks.gen'

const say = textOf(dayChecksText)
export interface SealedDayChecksDeps<TKind extends number> {
  store: SealedStore<TKind>
  audienceId: string
  kind: TKind
  /** The error for what the server altered or held back. */
  tampered: (message: string) => Error
  /** The error for a request refused, with the message the page shows. */
  refused: (message: string) => Error
  now?: () => number
  newId?: () => string
}

const checksOf = (id: string, d: StoredDayChecks): DayChecks => ({
  id,
  day: d.day,
  done: Object.fromEntries(
    Object.entries(d.done).map(([item, at]) => [item, isoOf(at)]),
  ),
})

export function createSealedDayChecks<TKind extends number>(
  deps: SealedDayChecksDeps<TKind>,
) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const entries = new DayChecksEntries(
    deps.store,
    deps.audienceId,
    deps.kind,
    deps.tampered,
  )

  /** Every day recorded, the newest first. */
  async function days(): Promise<DayChecks[]> {
    await entries.refresh()
    return entries.sorted().map(([id, e]) => checksOf(id, e.value))
  }

  /** Checks an item of a day as done, or takes the check back. */
  async function mark(input: {
    day: string
    itemId: string
    done: boolean
  }): Promise<void> {
    const day = dayOf(input.day)
    if (day === undefined) throw deps.refused(say('sealed-day-checks.refused'))
    await entries.refresh()
    return entries.change(() => {
      const at = now()
      const found = entries.onDay(day)
      const before = found?.[1].value.done ?? {}
      if (input.done === input.itemId in before)
        return { changes: [], result: () => undefined }
      const done = { ...before }
      if (input.done) done[input.itemId] = at
      else delete done[input.itemId]
      if (!found) {
        const next: StoredDayChecks = {
          schema: 1,
          day,
          done,
          createdAt: at,
          updatedAt: at,
        }
        return {
          changes: [entries.write(newId(), 0n, next)],
          result: () => undefined,
        }
      }
      const [id, entry] = found
      const next: StoredDayChecks = {
        ...entry.value,
        done,
        updatedAt: nextUpdated(at, entry.value.updatedAt),
      }
      return {
        changes: [entries.write(id, entry.version, next)],
        result: () => undefined,
      }
    })
  }

  return { days, mark }
}
