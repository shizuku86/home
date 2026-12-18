import { newestFirst } from '../sealed-records/newest-first'
import { SealedEntries } from '../sealed-records/sealed-entries'
import type { SealedChange } from '../sealed-records/sealed-entries'
import { parseStoredWeight } from './parse-stored-weight'
import { WeightTampered } from './weight-errors'
import { WEIGHT_KIND } from './weight-types'
import type { StoredWeight, WeightStore } from './weight-types'

/** The weight records of one audience (the sleep records'). */
export class WeightEntries extends SealedEntries<
  StoredWeight,
  typeof WEIGHT_KIND
> {
  constructor(store: WeightStore, audienceId: string) {
    super(store, audienceId, {
      kinds: [WEIGHT_KIND],
      parse: (json) => parseStoredWeight(json),
      tampered: () =>
        new WeightTampered(
          'the stored weight records do not match their signed index',
        ),
    })
  }

  /** The newest day first. */
  sorted() {
    return this.live().sort(newestFirst((w) => w.day))
  }

  /** The record of `day`, if there is one (the newest, should two be). */
  onDay(day: string) {
    return this.sorted().find(([, e]) => e.value.day === day)
  }
}

/** A record written over the version read (deleted without `record`). */
export const writeWeight = (
  id: string,
  expectedVersion: bigint,
  record?: StoredWeight,
): SealedChange<StoredWeight, typeof WEIGHT_KIND> => ({
  id,
  kind: WEIGHT_KIND,
  expectedVersion,
  value: record,
})
