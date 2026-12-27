/** The kinds of records that can be sent to the AI (docs/consult.md). */
export const consultKinds = [
  'meals',
  'cooking',
  'weight',
  'sleep',
  'routine',
  'cleaning',
] as const
export type ConsultKind = (typeof consultKinds)[number]

export const consultPeriods = ['7', '30', '90'] as const
export type ConsultPeriod = (typeof consultPeriods)[number]

/** What the API takes at most, in characters and messages (its consult-types.ts). */
export const consultLimits = {
  records: 40_000,
  question: 4_000,
  messages: 21,
  conversation: 60_000,
} as const
