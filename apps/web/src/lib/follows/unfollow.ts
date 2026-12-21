import { deleteFollowing } from './follows-api'
import type { Acting } from './follows-api'
import { forgetShelf } from './shelf-memory'

/** Stops following `id`, and forgets the shelf of theirs this tab read. */
export async function unfollow(user: string, id: string, persona?: Acting) {
  // Before and after: a read already under way must not bring it back.
  const viewer = persona ?? user
  forgetShelf(viewer, id)
  await deleteFollowing(user, id, persona)
  forgetShelf(viewer, id)
}
