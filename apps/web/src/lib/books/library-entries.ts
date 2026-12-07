import { LibraryTampered } from './library-tampered'
import type { LibraryStore } from './library-store'
import { refuse } from './refusal'
import { BOOK_KIND, parseStored } from './stored-book'
import type { StoredBook } from './stored-book'

export type Entry = { version: bigint; book: StoredBook }
/** A book written (or, without `book`, deleted) over the version read. */
export type Change = { id: string; expectedVersion: bigint; book?: StoredBook }
/** What a request changes, planned on the books as they are. */
export type Plan<T> = { changes: Change[]; result: () => T }

/**
 * The books of one library as last read from the encrypted store, and the
 * writes to it: read once, then kept in step with what is written here.
 */
export class LibraryEntries {
  private books = new Map<string, Entry>()
  /** Items that are tombstones: their IDs are never used again. */
  private deleted = new Set<string>()
  private loaded: Promise<void> | undefined
  /** The library's index as last read (see `readAt`). */
  latestIndex: { epoch: string; version: string } | undefined

  constructor(
    private readonly store: LibraryStore,
    readonly audienceId: string,
  ) {}

  async reload() {
    const content = await this.store.readAudience(this.audienceId)
    const { missing, mismatched, unlisted } = content.problems
    if (missing.length || mismatched.length || unlisted.length)
      throw new LibraryTampered(
        'the stored library does not match its signed index',
      )
    const next = new Map<string, Entry>()
    const gone = new Set<string>()
    for (const item of content.items) {
      if (item.kind !== BOOK_KIND) continue
      if (item.state !== 1) {
        gone.add(item.id)
        continue
      }
      next.set(item.id, { version: item.version, book: parseStored(item.json) })
    }
    this.books = next
    this.deleted = gone
    this.latestIndex = content.latestIndex
  }

  ensureLoaded() {
    this.loaded ??= this.reload().catch((cause: unknown) => {
      this.loaded = undefined
      throw cause
    })
    return this.loaded
  }

  /** Reads the books again on the next use. */
  forget() {
    this.loaded = undefined
  }

  /** Runs `plan` on the current books and writes what it returns; on a
   * conflict (another tab or device wrote), reads again and plans again. */
  async change<T>(plan: () => Plan<T>): Promise<T> {
    await this.ensureLoaded()
    for (let attempt = 1; ; attempt++) {
      const { changes, result } = plan()
      if (changes.length === 0) return result()
      try {
        await this.store.writeItems(
          this.audienceId,
          changes.map((c) => ({
            kind: BOOK_KIND,
            id: c.id,
            json: c.book && JSON.stringify(c.book),
            expectedVersion: c.expectedVersion,
          })),
        )
      } catch (cause) {
        // Groups written before a conflict stay written: read them back.
        this.loaded = undefined
        const conflict = (cause as { status?: number }).status === 409
        await this.ensureLoaded()
        if (conflict && attempt < 3) continue
        throw cause
      }
      for (const c of changes) {
        if (c.book)
          this.books.set(c.id, {
            version: c.expectedVersion + 1n,
            book: c.book,
          })
        else {
          this.books.delete(c.id)
          this.deleted.add(c.id)
        }
      }
      return result()
    }
  }

  get(id: string) {
    return this.books.get(id)
  }

  /** The book a request names; refused with 404 when there is none. */
  current(id: string): Entry {
    return this.books.get(id) ?? refuse(404, 'Not found')
  }

  live() {
    return [...this.books.entries()]
  }
}
