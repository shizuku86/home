import { useEffect, useMemo, useState } from 'react'
import type { Store } from '@shizuku86/e2ee'

import { useKeyring } from '#/lib/keys/keyring-context'
import { knownPersonas, loadPersonas } from './personas/known-personas'
import { personaStore } from './personas/persona-store'
import type { Persona } from './personas/persona'
import { readStored, writeStored } from './stored'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
// Which account the people pages act as (docs/accounts-design.md A2-4,
// 案A): chosen on the みんな page and kept for this tab. Records are the
// same on every account, so nothing else changes with it.

const key = (user: string) => `acting-account:${user}`

/** Shown when the account chosen could not be confirmed (`failed`). */
export const accountUnchecked = () => say('acting-account.account-unchecked')

export function useActingAccount() {
  const keyring = useKeyring()
  const user = keyring.authUserId
  const [personas, setPersonas] = useState<Persona[] | undefined>(() =>
    knownPersonas(user),
  )
  const [chosen, setChosen] = useState(() =>
    user ? readStored<string>('session', key(user)) : undefined,
  )
  const [failed, setFailed] = useState(false)
  // Bumped to read the list again (a profile saved changes it).
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!user) return
    setChosen(readStored<string>('session', key(user)))
    setFailed(false)
    let current = true
    loadPersonas(user)
      .then((list) => {
        if (current) setPersonas(list)
      })
      .catch(() => {
        if (current) setFailed(true)
      })
    return () => {
      current = false
    }
  }, [user, round])

  // An added account chosen in this tab is acted as once the list says it
  // is still there, and the main one only once it says it is not: until
  // then nothing acts, so a reload never acts as the wrong account.
  const listed = personas && knownPersonas(user) ? personas : undefined
  const resolving = chosen !== undefined && listed === undefined
  const acting =
    resolving || listed?.some((p) => p.id === chosen && !p.first)
      ? chosen
      : undefined
  const unlocked = keyring.status === 'unlocked'
  const { readVault, updateVault, currentUnlock } = keyring
  const [added, setAdded] = useState<{ id: string; store: Store }>()
  useEffect(() => {
    setAdded(undefined)
    if (!acting || resolving || !unlocked || !user) return
    let current = true
    personaStore(
      { authUserId: user, readVault, updateVault, currentUnlock },
      acting,
    )
      .then((store) => {
        if (current) setAdded({ id: acting, store })
      })
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [acting, resolving, unlocked, user, readVault, updateVault, currentUnlock])

  return useMemo(() => {
    const store = resolving
      ? undefined
      : acting
        ? added?.id === acting
          ? added.store
          : undefined
        : keyring.store
    return {
      personas: listed,
      /** The chosen account cannot be confirmed (the list did not load). */
      failed: resolving && failed,
      /** Known which account is acted as (`acting`, `viewer`). */
      settled: !resolving,
      /** The added account acted as; undefined for the main one. */
      acting,
      /** Whose eyes the shelves are read with (for the tab's caches). */
      viewer: acting ?? user ?? '',
      store,
      /** Reads the accounts again, after one of them changed. */
      reload() {
        setRound((n) => n + 1)
      },
      choose(id: string | undefined) {
        if (!user) return
        writeStored('session', key(user), id)
        setChosen(id)
      },
    }
  }, [acting, added, keyring.store, listed, resolving, failed, user])
}
