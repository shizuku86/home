/**
 * The order the record APIs list in: the latest `timeOf` first (an ISO
 * date or time, compared as text), then the latest made, then by ID.
 */
export function newestFirst<T extends { createdAt: number }>(
  timeOf: (value: T) => string,
) {
  return (
    [aId, a]: [string, { value: T }],
    [bId, b]: [string, { value: T }],
  ) => {
    const byTime = timeOf(b.value).localeCompare(timeOf(a.value))
    if (byTime) return byTime
    const byCreated = b.value.createdAt - a.value.createdAt
    if (byCreated) return byCreated
    return aId < bId ? 1 : aId > bId ? -1 : 0
  }
}
