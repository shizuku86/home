import { DayEntries } from '../sealed-records/day-entries'
import type { SealedStore } from '../sealed-records/sealed-store'
import { parseStoredDayChecks } from './parse-stored-day-checks'
import type { StoredDayChecks } from './day-checks-types'

/** The days' checks of one kind in one audience. */
export class DayChecksEntries<TKind extends number> extends DayEntries<
  StoredDayChecks,
  TKind
> {
  constructor(
    store: SealedStore<TKind>,
    audienceId: string,
    kind: TKind,
    /** The error for what the server altered or held back. */
    tampered: (message: string) => Error,
  ) {
    super(store, audienceId, kind, {
      parse: (json) => {
        const parsed = parseStoredDayChecks(json)
        if (!parsed) throw tampered('a stored day of checks is not readable')
        return parsed
      },
      tampered: () => tampered('the stored days do not match their index'),
    })
  }
}
