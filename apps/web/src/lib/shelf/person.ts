export type Relation = 'none' | 'asked' | 'accepted'

export interface Person {
  id: string
  name: string
  /** Their ID, shown as @handle. */
  handle?: string
  /** Their self-introduction; empty if none. */
  bio?: string
  iconUrl?: string | null
  /** Whether I follow them. */
  following: Relation
  /** Whether they follow me. */
  follower: Relation
}
