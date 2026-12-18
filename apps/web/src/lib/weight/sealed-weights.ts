// The weight records in encrypted storage: one item per day, of kind
// `weight`, in the sleep records' audience (the health records' space),
// which only its owner reads.

import { isoOf, nextUpdated } from '../sealed-records/record-times'
import { WeightRefused } from './weight-errors'
import { WeightEntries, writeWeight } from './weight-entries'
import type { StoredWeight, WeightRecord, WeightStore } from './weight-types'
import { dayOf, kgOf } from './weight-values'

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
    if (day === undefined) throw new WeightRefused('日付を入力してください。')
    if (kg === undefined)
      throw new WeightRefused('体重は 1〜500 kg の数で入力してください。')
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
          changes: [writeWeight(id, entry.version, next)],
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
        changes: [writeWeight(id, 0n, next)],
        result: () => recordOf(id, next),
      }
    })
  }

  /** Deletes a record, unless it changed since `seen` was read. */
  async function remove(seen: WeightRecord): Promise<void> {
    await entries.refresh()
    return entries.change(() => {
      const entry = entries.get(seen.id)
      if (!entry)
        return {
          changes: [],
          result: () => {
            throw new WeightRefused(
              '記録が見つかりません。一覧を更新してください。',
            )
          },
        }
      if (isoOf(entry.value.updatedAt) !== seen.updatedAt)
        return {
          changes: [],
          result: () => {
            throw new WeightRefused(
              '別の画面で記録が変わりました。一覧を更新してください。',
            )
          },
        }
      return {
        changes: [writeWeight(seen.id, entry.version)],
        result: () => undefined,
      }
    })
  }

  return { list, record, remove }
}

export type SealedWeights = ReturnType<typeof createSealedWeights>
