import { newestFirst } from './newest-first'
import { SealedEntries } from './sealed-entries'
import type { SealedChange } from './sealed-entries'
import type { SealedStore } from './sealed-store'

/**
 * Records kept one a day (the weights, the morning routine's days): the
 * newest day first, and the record of a day found by its date.
 */
export class DayEntries<
  T extends { day: string; createdAt: number },
  TKind extends number,
> extends SealedEntries<T, TKind> {
  constructor(
    store: SealedStore<TKind>,
    audienceId: string,
    private readonly kind: TKind,
    options: { parse: (json: string) => T; tampered: () => Error },
  ) {
    super(store, audienceId, {
      kinds: [kind],
      parse: (json) => options.parse(json),
      tampered: options.tampered,
    })
  }

  /** The newest day first. */
  sorted() {
    return this.live().sort(newestFirst((value) => value.day))
  }

  /** The record of `day`, if there is one (the newest, should two be). */
  onDay(day: string) {
    return this.sorted().find(([, e]) => e.value.day === day)
  }

  /** A record written over the version read (deleted without `value`). */
  write(
    id: string,
    expectedVersion: bigint,
    value?: T,
  ): SealedChange<T, TKind> {
    return { id, kind: this.kind, expectedVersion, value }
  }
}
