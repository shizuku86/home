import { createSealedBooks } from '../../apps/web/src/lib/sealed-books'
import type { BookView } from '../../apps/web/src/lib/books/book-view'
import type { Owner } from './owner'

/**
 * The owner's encrypted library, opened in the test with their keys: to put
 * books in before the page opens, and to read what the page saved.
 */
export class Library {
  private constructor(
    private readonly books: ReturnType<typeof createSealedBooks>,
  ) {}

  static async of(owner: Owner) {
    let last = 0
    const audienceId = await owner.space('library', () =>
      owner.store.privateAudience(),
    )
    return new Library(
      createSealedBooks({
        store: owner.store,
        audienceId,
        catalog: async () => null,
        // Never the same time twice: books added in turn sort in turn.
        now: () => (last = Math.max(Date.now(), last + 1)),
      }),
    )
  }

  /** Registers a book as the form does; its stored view. */
  async add(fields: Record<string, unknown>): Promise<BookView> {
    const added = await this.books.request('POST', '', fields)
    if (added.status !== 201)
      throw new Error(`add: ${added.status} ${JSON.stringify(added.json)}`)
    return added.json as BookView
  }

  /** Registers books in turn; their ids, in the same order. */
  async addAll(books: Record<string, unknown>[]): Promise<string[]> {
    const ids: string[] = []
    for (const book of books) ids.push((await this.add(book)).id)
    return ids
  }

  /** Changes many books at once, as the bulk editor does. */
  async editAll(ids: string[], changes: Record<string, unknown>) {
    await this.books.reload()
    const edited = await this.books.request('POST', '/bulk', { ids, changes })
    if (edited.status !== 200) throw new Error(`bulk: ${edited.status}`)
  }

  /** Changes a book as the editor does. */
  async edit(id: string, fields: Record<string, unknown>): Promise<BookView> {
    await this.books.reload()
    const edited = await this.books.request('PATCH', `/${id}`, fields)
    if (edited.status !== 200) throw new Error(`edit: ${edited.status}`)
    return edited.json as BookView
  }

  /** Deletes a book, as from another tab. */
  async remove(id: string) {
    await this.books.reload()
    const removed = await this.books.request('DELETE', `/${id}`)
    if (removed.status !== 204) throw new Error(`remove: ${removed.status}`)
  }

  /** A book as stored now. */
  async book(id: string): Promise<BookView | undefined> {
    await this.books.reload()
    return this.books.list().find((book) => book.id === id)
  }

  /** Every book as stored now. */
  async all(): Promise<BookView[]> {
    await this.books.reload()
    return this.books.list()
  }
}
