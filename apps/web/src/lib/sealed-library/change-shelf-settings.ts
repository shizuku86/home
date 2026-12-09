import type { ShelfSettings } from '../shelf/shelf-settings'
import type { SyncOptions } from './library-vault'

/**
 * Saves how `persona` (the user's ID for the main account) shows its
 * shelf. Showing only the rated books leaves some out: the shelves are
 * written without them first, and the choice saved only then. Anything
 * else is saved first and the shelves brought in line after.
 */
export async function changeShelfSettings({
  persona,
  user,
  settings,
  current,
  sync,
  save,
}: {
  persona: string
  user: string
  settings: ShelfSettings
  current: ShelfSettings
  sync: (options?: SyncOptions) => Promise<void>
  save: () => Promise<unknown>
}) {
  const narrows = settings.ratedOnly && !current.ratedOnly
  if (narrows)
    await sync({
      shelf: { [persona]: settings },
      // An added account's failure is thrown only when it is required.
      ...(persona === user ? {} : { required: persona }),
    })
  await save()
  if (!narrows) sync().catch(() => undefined)
}
