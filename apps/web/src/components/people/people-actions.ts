import type { Store } from '@shizuku86/e2ee'

/** What a row's buttons need to follow, accept and remove as the viewer. */
export interface PeopleActions {
  store: Store
  /** The signed-in user. */
  user: string
  /** The added account acted as; undefined for the main one. */
  persona: string | undefined
  /** One action at a time is running. */
  busy: boolean
  /** Runs one action; `shelf` when the followers changed and it syncs. */
  run: (action: () => Promise<unknown>, shelf?: boolean) => Promise<void>
}
