import { booksFetch } from '#/lib/library-route'
import { narrowFirst } from '#/lib/shown-to'
import type { SyncOptions } from '#/lib/sealed-library/library-vault'
import { changesOf } from './bulk-draft'
import type { Draft } from './bulk-draft'
import type { Field } from './bulk-fields'

/**
 * Applies the chosen settings to the books; how many changed. Made private,
 * the books are taken off every shelf (the public copies too) first, and
 * saved only then.
 */
export async function saveBulkEdit({
  ids,
  chosen,
  draft,
  syncShelf,
}: {
  ids: ReadonlySet<string>
  chosen: Field[]
  draft: Draft
  syncShelf: (options?: SyncOptions) => Promise<void>
}) {
  const save = async () => {
    const response = await booksFetch(`/bulk`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ids: [...ids],
        changes: changesOf(chosen, draft),
      }),
    })
    if (!response.ok) throw new Error('Bulk update failed')
    return ((await response.json()) as { updated: number }).updated
  }
  return chosen.includes('visibility') && !draft.visible
    ? narrowFirst({
        books: (all) =>
          all.map((b) =>
            ids.has(b.id) ? { ...b, visibility: 'private' as const } : b,
          ),
        sync: syncShelf,
        save,
      })
    : save()
}
