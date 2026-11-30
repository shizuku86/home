export interface ItemInput {
  name: string
  category: string | null
  notes: string | null
  startedAt: string | null
  lifetimeDays: number | null
  expiresAt: string | null
  reminderLeadDays: number
  status: 'active' | 'consumed' | 'discarded'
}
export interface Item extends ItemInput {
  id: string
  remindAt: string | null
  notifiedAt: string | null
}

// datetime-local displays the user's local time; API values always include a zone.
export function localDateTime(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 23)
}
export function changedFields(original: ItemInput, next: ItemInput) {
  return Object.fromEntries(
    Object.entries(next).filter(
      ([key, value]) => original[key as keyof ItemInput] !== value,
    ),
  )
}
