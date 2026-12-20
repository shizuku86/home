/**
 * A day's checks as stored (encrypted) in their item: version 1 of the
 * format. The morning routine's mornings and the cleaning's days.
 */
export interface StoredDayChecks {
  schema: 1
  /** The local date, as `2026-12-18`. */
  day: string
  /** When each checked item was done (milliseconds), by item ID. */
  done: Record<string, number>
  createdAt: number
  updatedAt: number
}

/** A day's checks as the page shows them. */
export interface DayChecks {
  id: string
  day: string
  /** When each checked item was done (ISO), by item ID. */
  done: Record<string, string>
}
