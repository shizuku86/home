import { useEffect, useRef, useState } from 'react'

import { errorText } from '#/lib/error-text'
import { loadPeople } from '#/lib/follows/shelf-memory'
import type { Acting } from '#/lib/follows/follows-api'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import type { Person } from '#/lib/shelf/person'
import { nobodyShown, shownPeople } from './follow-lists'
import type { FollowList } from './follow-lists'

import { textOf } from '#/lib/text/text'
import newFollowsText from '#/text/new-follows.gen'

const say = textOf(newFollowsText)

/** One change to how a person and the account follow each other. */
export interface FollowChange {
  person: Person
  send: () => Promise<unknown>
  /** What it leaves, once sent. */
  result: Partial<Pick<Person, 'following' | 'follower'>>
}

/**
 * The people of one list as `viewer` sees them, and `change`, which sends
 * one change at a time and says whether it was made. Reading needs no keys.
 */
export function useFollowPeople(
  list: FollowList,
  viewer: string,
  /** The added account acted as; undefined for the main one. */
  persona: Acting,
) {
  const { syncShelf } = useSealedLibrary()
  const [state, setState] = useState<{
    people: Person[]
    shown: typeof nobodyShown
  }>()
  const [attempt, setAttempt] = useState(0)
  const [loadError, setLoadError] = useState<string>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  // At once, before the buttons are drawn disabled.
  const running = useRef(false)

  const show = (people: Person[]) =>
    setState((last) => ({
      people,
      shown: shownPeople(last?.shown ?? nobodyShown, people, list),
    }))

  useEffect(() => {
    let current = true
    setLoadError(undefined)
    loadPeople(viewer, persona)
      .then((people) => {
        if (current) show(people)
      })
      .catch((cause: unknown) => {
        if (current) setLoadError(errorText(cause))
      })
    return () => {
      current = false
    }
    // `show` only reads `list`.
  }, [viewer, persona, list, attempt])

  async function change({ person, send, result }: FollowChange) {
    if (running.current) return false
    running.current = true
    setBusy(true)
    setError(undefined)
    try {
      await send()
      setState(
        (last) =>
          last && {
            ...last,
            people: last.people.map((p) =>
              p.id === person.id ? { ...p, ...result } : p,
            ),
          },
      )
      // The followers changed: their keys and shelf follow. One that fails
      // is tried again by itself, and the change itself is made.
      if (result.follower) syncShelf().catch(() => undefined)
      // Made even if the list cannot be read again just now.
      await loadPeople(viewer, persona)
        .then(show)
        .catch(() => undefined)
      return true
    } catch (cause) {
      setError(
        cause instanceof Error && /keys changed/.test(cause.message)
          ? say('keys-changed')
          : errorText(cause),
      )
      return false
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  const pick = (ids: string[]) =>
    ids.flatMap((id) => state?.people.find((p) => p.id === id) ?? [])
  return {
    /** Undefined until read. */
    lists: state && {
      waiting: pick(state.shown.waiting),
      listed: pick(state.shown.listed),
    },
    loadError,
    reload: () => setAttempt((n) => n + 1),
    busy,
    error,
    clearError: () => setError(undefined),
    change,
  }
}
