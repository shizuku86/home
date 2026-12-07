/**
 * The library index the books were read at: a copy is kept only while the
 * library is still at it (no write since), so a tab holding older books
 * cannot put back a book taken off meanwhile.
 */
export function readAtOf(value: unknown) {
  if (typeof value !== 'object' || value === null) return undefined
  const { audienceId, epoch, version } = value as Record<string, unknown>
  const counter = (v: unknown) =>
    typeof v === 'string' && /^\d{1,15}$/.test(v) ? Number(v) : undefined
  if (typeof audienceId !== 'string' || audienceId.length > 64) return undefined
  const e = counter(epoch)
  const n = counter(version)
  return e === undefined || n === undefined
    ? undefined
    : { audienceId, epoch: e, version: n }
}
