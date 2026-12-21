/** One page of a list: how many records, from which one (0 the first). */
export interface ListPage {
  limit: number
  offset: number
}

/** The records of `page` among all of them, in order. */
export const pageOf = <T>(all: T[], page: ListPage) =>
  all.slice(page.offset, page.offset + page.limit)
