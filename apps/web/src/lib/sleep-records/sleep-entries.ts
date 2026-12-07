import { SealedEntries } from '../sealed-records/sealed-entries'
import type { SealedChange, SealedPlan } from '../sealed-records/sealed-entries'
import { parseStoredSleep } from './parse-stored-sleep'
import { SleepTampered } from './sleep-tampered'
import { latestOf } from './sleep-times'
import { SLEEP_KIND } from './sleep-types'
import type { SleepResponse, SleepStore, StoredSleep } from './sleep-types'

export type SleepPlan = SealedPlan<
  StoredSleep,
  typeof SLEEP_KIND,
  SleepResponse
>

/** The sleep records of one audience. */
export class SleepEntries extends SealedEntries<
  StoredSleep,
  typeof SLEEP_KIND
> {
  constructor(store: SleepStore, audienceId: string) {
    super(store, audienceId, {
      kinds: [SLEEP_KIND],
      parse: (json) => parseStoredSleep(json),
      tampered: () =>
        new SleepTampered(
          'the stored sleep records do not match their signed index',
        ),
    })
  }

  /** Newest first, as the API lists them. */
  sorted() {
    return this.live().sort(([aId, a], [bId, b]) => {
      const byTime = latestOf(b.value).localeCompare(latestOf(a.value))
      if (byTime) return byTime
      const byCreated = b.value.createdAt - a.value.createdAt
      if (byCreated) return byCreated
      return aId < bId ? 1 : aId > bId ? -1 : 0
    })
  }
}

/** A record written over the version read (deleted without `record`). */
export const writeSleep = (
  id: string,
  expectedVersion: bigint,
  record?: StoredSleep,
): SealedChange<StoredSleep, typeof SLEEP_KIND> => ({
  id,
  kind: SLEEP_KIND,
  expectedVersion,
  value: record,
})
