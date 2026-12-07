/** A request about a book the library refused, with its status. */
export class BookRequestError extends Error {
  constructor(readonly status: number) {
    super(`book request failed (${status})`)
  }
}
