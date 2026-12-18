import { DayEntries } from '../sealed-records/day-entries'
import { parseStoredWeight } from './parse-stored-weight'
import { WeightTampered } from './weight-errors'
import { WEIGHT_KIND } from './weight-types'
import type { StoredWeight, WeightStore } from './weight-types'

/** The weight records of one audience (the sleep records'). */
export class WeightEntries extends DayEntries<
  StoredWeight,
  typeof WEIGHT_KIND
> {
  constructor(store: WeightStore, audienceId: string) {
    super(store, audienceId, WEIGHT_KIND, {
      parse: parseStoredWeight,
      tampered: () =>
        new WeightTampered(
          'the stored weight records do not match their signed index',
        ),
    })
  }
}
