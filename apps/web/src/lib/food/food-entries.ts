import { SealedEntries } from '../sealed-records/sealed-entries'
import type {
  SealedChange,
  SealedEntry,
  SealedPlan,
} from '../sealed-records/sealed-entries'
import { COOKING_KIND, MEAL_KIND, codeOf } from './food-kinds'
import type { FoodKind, FoodKindCode } from './food-kinds'
import { FoodTampered } from './food-tampered'
import type { FoodResponse, FoodStore, StoredFood } from './food-types'
import { parseStoredFood } from './parse-stored-food'

export type FoodEntry = SealedEntry<StoredFood, FoodKindCode>
export type FoodPlan<TResult = FoodResponse> = SealedPlan<
  StoredFood,
  FoodKindCode,
  TResult
>

/** The meal and cooking records of one audience. */
export class FoodEntries extends SealedEntries<StoredFood, FoodKindCode> {
  constructor(store: FoodStore, audienceId: string) {
    super(store, audienceId, {
      kinds: [MEAL_KIND, COOKING_KIND],
      parse: (json, kind) => parseStoredFood(json, kind === COOKING_KIND),
      tampered: () =>
        new FoodTampered(
          'the stored food records do not match their signed index',
        ),
    })
  }

  /** The record a request names, when it is of the page's kind. */
  ofKind(kind: FoodKind, id: string) {
    const entry = this.get(id)
    return entry?.kind === codeOf(kind) ? entry : undefined
  }

  /** As the API: newest day first, then the latest made. */
  sorted(kind: FoodKind) {
    const code = codeOf(kind)
    return this.live()
      .filter(([, e]) => e.kind === code)
      .sort(([aId, a], [bId, b]) => {
        const byDay = b.value.recordedOn.localeCompare(a.value.recordedOn)
        if (byDay) return byDay
        const byCreated = b.value.createdAt - a.value.createdAt
        if (byCreated) return byCreated
        return aId < bId ? 1 : aId > bId ? -1 : 0
      })
  }
}

/** A record written over the version read. */
export const rewrite = (
  id: string,
  entry: FoodEntry,
  value: StoredFood,
): SealedChange<StoredFood, FoodKindCode> => ({
  id,
  kind: entry.kind,
  expectedVersion: entry.version,
  value,
})
