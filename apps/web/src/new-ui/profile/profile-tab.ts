/** The parts of the new profile, in the order of their tabs. */
export const profileTabs = [
  'monologue',
  'liked',
  'bookmarked',
  'sleep',
] as const

export type ProfileTab = (typeof profileTabs)[number]

/** The tab named in the address; the first one if none or unknown. */
export function parseProfileTab(value: unknown): ProfileTab {
  return profileTabs.find((tab) => tab === value) ?? 'monologue'
}
