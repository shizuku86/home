import { useEffect, useMemo, useState } from 'react'
import type { Store } from '@shizuku86/e2ee'

import { useKeyring } from './keyring'
import { listPersonas, personaStore } from './personas'
import type { Persona } from './personas'
import { readStored, writeStored } from './stored'

// Which account the people pages act as (docs/accounts-design.md A2-4,
// 案A): chosen on the みんな page and kept for this tab. Records are the
// same on every account, so nothing else changes with it.

const key = (user: string) => `acting-account:${user}`

/** The personas of each user, read once per tab and kept here. */
let known: { user: string; personas: Persona[] } | undefined

export function useActingAccount() {
  const keyring = useKeyring()
  const user = keyring.authUserId
  const [personas, setPersonas] = useState(() =>
    known && known.user === user ? known.personas : undefined,
  )
  const [chosen, setChosen] = useState(() =>
    user ? readStored<string>('session', key(user)) : undefined,
  )
  useEffect(() => {
    if (!user) return
    setChosen(readStored<string>('session', key(user)))
    let current = true
    listPersonas(user)
      .then((list) => {
        known = { user, personas: list }
        if (current) setPersonas(list)
      })
      .catch(() => {
        // Without the list, only the main account is offered.
        if (current) setPersonas(undefined)
      })
    return () => {
      current = false
    }
  }, [user])

  // An added account still there; else the main one (undefined).
  const acting = personas?.some((p) => p.id === chosen && !p.first)
    ? chosen
    : undefined
  const unlocked = keyring.status === 'unlocked'
  const { readVault, updateVault } = keyring
  const [added, setAdded] = useState<{ id: string; store: Store }>()
  useEffect(() => {
    setAdded(undefined)
    if (!acting || !unlocked || !user) return
    let current = true
    personaStore({ authUserId: user, readVault, updateVault }, acting)
      .then((store) => {
        if (current) setAdded({ id: acting, store })
      })
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [acting, unlocked, user, readVault, updateVault])

  return useMemo(() => {
    const store = acting
      ? added?.id === acting
        ? added.store
        : undefined
      : keyring.store
    return {
      personas,
      /** The added account acted as; undefined for the main one. */
      acting,
      /** Whose eyes the shelves are read with (for the tab's caches). */
      viewer: acting ?? user ?? '',
      store,
      choose(id: string | undefined) {
        if (!user) return
        writeStored('session', key(user), id)
        setChosen(id)
      },
    }
  }, [acting, added, keyring.store, personas, user])
}
