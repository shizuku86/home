/** An answer to a request of the books API, as the server would give it. */
export type LibraryResponse = { status: number; json?: unknown }

export const answer = (status: number, json?: unknown): LibraryResponse => ({
  status,
  json,
})

export const fail = (status: number, error: string, extra?: object) =>
  answer(status, { error, ...extra })
