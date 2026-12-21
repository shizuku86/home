// The weight records in encrypted storage: one item per day, of kind
// `weight`, in the sleep records' audience (the health records' space),
// which only its owner reads.

import { isoOf, nextUpdated } from '../sealed-records/record-times'
import { RecordRefused, refusedPlan } from '#/lib/sealed-records/record-refused'
import { WeightEntries } from './weight-entries'
import type { StoredWeight, WeightRecord, WeightStore } from './weight-types'
import { dayOf, kgOf } from './weight-values'

import { textOf } from '../text/text'
import weightText from '../../text/weight.gen'

const say = textOf(weightText)
export interface SealedWeightsDeps {
  store: WeightStore
  audienceId: string
  now?: () => number
  newId?: () => string
}

const recordOf = (id: string, w: StoredWeight): WeightRecord => ({
  id,
  day: w.day,
  kg: w.kg,
  updatedAt: isoOf(w.updatedAt),
})

export function createSealedWeights(deps: SealedWeightsDeps) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const entries = new WeightEntries(deps.store, deps.audienceId)

  /** Every record, the newest day first. */
  async function list(): Promise<WeightRecord[]> {
    await entries.refresh()
    return entries.sorted().map(([id, e]) => recordOf(id, e.value))
  }

  /**
   * Records the weight of a day: a day already recorded is written over,
   * so each day keeps one weight.
   */
  async function record(input: {
    day: unknown
    kg: unknown
  }): Promise<WeightRecord> {
    const day = dayOf(input.day)
    const kg = kgOf(input.kg)
    if (day === undefined)
      throw new RecordRefused(say('sealed-weights.record-refused'))
    if (kg === undefined)
      throw new RecordRefused(say('sealed-weights.record-refused-2'))
    await entries.refresh()
    return entries.change(() => {
      const at = now()
      const found = entries.onDay(day)
      if (found) {
        const [id, entry] = found
        const next: StoredWeight = {
          ...entry.value,
          kg,
          updatedAt: nextUpdated(at, entry.value.updatedAt),
        }
        return {
          changes: [entries.write(id, entry.version, next)],
          result: () => recordOf(id, next),
        }
      }
      const id = newId()
      const next: StoredWeight = {
        schema: 1,
        day,
        kg,
        createdAt: at,
        updatedAt: at,
      }
      return {
        changes: [entries.write(id, 0n, next)],
        result: () => recordOf(id, next),
      }
    })
  }

  /** Deletes a record, unless it changed since `seen` was read. */
  async function remove(seen: WeightRecord): Promise<void> {
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(seen.id)
      if (!entry) return refusedPlan(say('sealed-weights.refused-plan'))
      if (isoOf(entry.value.updatedAt) !== seen.updatedAt)
        return refusedPlan(say('sealed-weights.refused-plan-2'))
      return {
        changes: [entries.write(seen.id, entry.version)],
        result: () => undefined,
      }
    })
  }

  return { list, record, remove }
}

export type SealedWeights = ReturnType<typeof createSealedWeights>
