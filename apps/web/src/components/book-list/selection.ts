/** Which of the given books are chosen, and how to flip them together. */
export interface Selection {
  /** Whether any book is chosen; check boxes then stay in sight. */
  any: boolean
  state: (ids: string[]) => 'all' | 'some' | 'none'
  toggle: (ids: string[]) => void
}
