/**
 * When each alarm last rang on this device, so a reload or a clock turned
 * back does not ring the same time twice. Only ids and times are kept, in
 * this browser, apart for each user.
 */
const keyOf = (user: string) => `clock-rung:${user}`

function read(user: string): Record<string, number> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(keyOf(user)) ?? '{}')
    return typeof kept === 'object' && kept !== null
      ? (kept as Record<string, number>)
      : {}
  } catch {
    return {}
  }
}

export const lastRung = (user: string, id: string) => read(user)[id] ?? 0

export function markRung(user: string, id: string, at: number, ids: string[]) {
  // Alarms deleted since are dropped, so the list does not grow.
  const kept = Object.fromEntries(
    Object.entries(read(user)).filter(([alarm]) => ids.includes(alarm)),
  )
  localStorage.setItem(keyOf(user), JSON.stringify({ ...kept, [id]: at }))
}
