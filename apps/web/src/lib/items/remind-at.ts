import type { ItemFields } from './item-fields'

const day = 86_400_000

/** When to remind, as the API: undefined when it cannot be worked out. */
export function remindAtOf(input: ItemFields): number | null | undefined {
  if (input.lifetimeDays !== null && input.startedAt === null) return undefined
  const deadlines = [
    input.expiresAt,
    input.startedAt === null || input.lifetimeDays === null
      ? null
      : input.startedAt + input.lifetimeDays * day,
  ].filter((v): v is number => v !== null)
  return deadlines.length
    ? Math.min(...deadlines) - input.reminderLeadDays * day
    : null
}
