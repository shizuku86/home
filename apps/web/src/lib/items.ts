import type { ItemView } from './items/item-types'

/** What the item form edits: an item as the API answers it, less what it sets. */
export type ItemInput = Omit<
  ItemView,
  'id' | 'remindAt' | 'notifiedAt' | 'createdAt' | 'updatedAt'
>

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
