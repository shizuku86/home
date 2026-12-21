// The cleaning in encrypted storage: its chores (one item, of kind
// `cleaning`) and each day's chores done (one item a day, of kind
// `cleaningDay`), in the sleep records' audience, which only its owner
// reads.

import { createSealedDayChecks } from '../day-checks/sealed-day-checks'
import { createSealedSingleItem } from '../sealed-records/sealed-single-item'
import { choresOf, defaultChores } from './cleaning-chores'
import { CleaningTampered } from './cleaning-errors'
import { RecordRefused } from '#/lib/sealed-records/record-refused'
import { CLEANING_DAY_KIND, CLEANING_KIND } from './cleaning-types'
import type { Chore, CleaningStore } from './cleaning-types'

import { textOf } from '../text/text'
import cleaningText from '../../text/cleaning.gen'

const say = textOf(cleaningText)
export interface SealedCleaningDeps {
  store: CleaningStore
  audienceId: string
  now?: () => number
  newId?: () => string
}

export function createSealedCleaning(deps: SealedCleaningDeps) {
  const item = createSealedSingleItem({
    ...deps,
    kind: CLEANING_KIND,
    valueOf: (stored) => {
      const kept = choresOf(stored.chores)
      return kept && { chores: kept }
    },
    name: 'chores',
  })
  const checks = createSealedDayChecks({
    ...deps,
    kind: CLEANING_DAY_KIND,
    tampered: (message) => new CleaningTampered(message),
    refused: (message) => new RecordRefused(message),
  })

  /** The chores in order: the defaults until the user changes them. */
  async function chores(): Promise<Chore[]> {
    return (await item.get())?.chores ?? defaultChores.map((c) => ({ ...c }))
  }

  /** Keeps the chores; refuses ones that cannot be kept. */
  async function saveChores(next: unknown) {
    const kept = choresOf(next)
    if (!kept) throw new RecordRefused(say('sealed-cleaning.record-refused'))
    await item.put({ chores: kept })
    return kept
  }

  /** Checks a chore of a day as done, or takes the check back. */
  const mark = (input: { day: string; choreId: string; done: boolean }) =>
    checks.mark({ day: input.day, itemId: input.choreId, done: input.done })

  return { chores, saveChores, days: checks.days, mark }
}

export type SealedCleaning = ReturnType<typeof createSealedCleaning>
