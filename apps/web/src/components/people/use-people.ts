import { useCallback, useEffect, useState } from 'react'
import { errorText } from '#/lib/error-text'
import { loadPeople, loadShelves } from '#/lib/follows/shelf-memory'
import type { Person } from '#/lib/shelf/person'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import type { Store } from '@shizuku86/e2ee'

import { textOf } from '#/lib/text/text'
import peopleText from '#/text/people.gen'

const say = textOf(peopleText)
/**
 * Everyone as `viewer` sees them, and `run`, which does one follow action
 * at a time and reads the list again after it (and the shelf, if asked).
 */
export function usePeople(
  viewer: string,
  /** The added account acted as; undefined for the main one. */
  persona: string | undefined,
  store: Store | undefined,
) {
  const { syncShelf } = useSealedLibrary()
  const [people, setPeople] = useState<Person[]>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()

  const load = useCallback(async () => {
    try {
      // Not before the account acted as is settled (its store made).
      if (!store) return
      const list = await loadPeople(viewer, persona)
      setPeople(list)
      // Read the shelves of those followed now, so opening one is instant.
      const followed = list
        .filter((p) => p.following === 'accepted')
        .map((p) => p.id)
      if (viewer) loadShelves(store, viewer, followed).catch(() => undefined)
    } catch (cause) {
      setMessage(errorText(cause))
    }
  }, [viewer, persona, store])
  useEffect(() => {
    void load()
  }, [load])

  async function run(action: () => Promise<unknown>, shelf = false) {
    setBusy(true)
    setMessage(undefined)
    try {
      await action()
      await load()
      if (shelf) await syncShelf()
    } catch (cause) {
      setMessage(
        cause instanceof Error && /keys changed/.test(cause.message)
          ? say('use-people.set-message')
          : errorText(cause),
      )
    }
    setBusy(false)
  }

  return { people, busy, message, run }
}
