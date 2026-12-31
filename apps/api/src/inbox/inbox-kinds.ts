/** What an inbox item holds (docs/food-inbox.md). */
export const inboxKinds = ['food', 'meal'] as const

export type InboxKind = (typeof inboxKinds)[number]
