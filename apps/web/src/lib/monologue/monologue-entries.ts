import { SealedEntries } from '../sealed-records/sealed-entries'
import type { SealedChange } from '../sealed-records/sealed-entries'
import { MonologueTampered } from './monologue-errors'
import { POST_KIND } from './monologue-types'
import type { MonologueStore, StoredPost } from './monologue-types'
import { parseStoredPost } from './parse-stored-post'

/** The ひとりごと posts of one audience. */
export class MonologueEntries extends SealedEntries<
  StoredPost,
  typeof POST_KIND
> {
  constructor(store: MonologueStore, audienceId: string) {
    super(store, audienceId, {
      kinds: [POST_KIND],
      parse: (json) => parseStoredPost(json),
      tampered: () =>
        new MonologueTampered(
          'the stored posts do not match their signed index',
        ),
    })
  }

  /** The newest post first. */
  sorted() {
    return this.live().sort(
      ([a, x], [b, y]) =>
        y.value.createdAt - x.value.createdAt || (a < b ? 1 : -1),
    )
  }

  /** A post written (or, without `value`, deleted) over `version`. */
  write(
    id: string,
    version: bigint,
    value?: StoredPost,
  ): SealedChange<StoredPost, typeof POST_KIND> {
    return { id, kind: POST_KIND, expectedVersion: version, value }
  }
}
