import { useEffect, useMemo, useState } from 'react'
import type { Store } from '@shizuku86/e2ee'

import { apiOrigin, authClient } from '../auth-client'
import { useKeyring } from '#/lib/keys/keyring-context'
import { openSpace } from './open-space'
import type { SpaceName, SpaceVault } from './open-space'
import type { SpaceRoute } from './space-route'

/** A request to the API (`path` below `/api/v1`), with the session. */
const send = (path: string, init?: RequestInit) =>
  fetch(`${apiOrigin}/api/v1${path}`, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
  })

/** How long to wait before trying again to open a space that failed. */
const RETRY_MS = 30_000

/**
 * Opens one kind of records with the user's keys, the first time making
 * the place they are kept, and points `route` at them: open, closed (the
 * keys are), or not known yet. Returns the open engine.
 *
 * `build` makes the engine of the records in the audience found; it may
 * return undefined while something else it needs is not ready.
 */
export function useSealedSpace<TEngine>({
  space,
  route,
  make = (store) => store.createAudience(),
  build,
}: {
  space: SpaceName
  route: SpaceRoute<TEngine>
  make?: (store: Store) => Promise<string>
  build: (store: Store, audienceId: string, user: string) => TEngine | undefined
}): TEngine | undefined {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const keyring = useKeyring()
  // The store is this signed-in user's only: one left from another sign-in
  // must not read or write their records.
  const store = keyring.authUserId === userId ? keyring.store : undefined
  const kept = (keyring.vault as SpaceVault | undefined)?.[space]?.audienceId
  const [opened, setOpened] = useState<{ store: Store; audienceId: string }>()
  const [run, setRun] = useState(0)
  const audienceId =
    kept ?? (opened?.store === store ? opened?.audienceId : undefined)

  const { readVault, updateVault } = keyring
  useEffect(() => {
    if (!store || !userId || kept) return
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    openSpace({
      space,
      user: userId,
      readVault: () => readVault() as SpaceVault | undefined,
      updateVault: (change) =>
        updateVault((vault) => change(vault as SpaceVault) as typeof vault),
      make: () => make(store),
      fetch: send,
    })
      .then((id) => {
        if (current) setOpened({ store, audienceId: id })
      })
      // Offline, say: tried again a while later.
      .catch(() => {
        if (current) timer = setTimeout(() => setRun((n) => n + 1), RETRY_MS)
      })
    return () => {
      current = false
      clearTimeout(timer)
    }
    // `make` is the caller's; it is read when the space is opened.
  }, [store, userId, kept, space, readVault, updateVault, run])

  const engine = useMemo(
    () =>
      store && audienceId && userId
        ? build(store, audienceId, userId)
        : undefined,
    [store, audienceId, userId, build],
  )
  const closed =
    !userId ||
    keyring.status === 'signed-out' ||
    keyring.status === 'not-set-up' ||
    keyring.status === 'locked' ||
    keyring.status === 'error'
  route.set(
    engine ? { kind: 'open', engine } : closed ? { kind: 'locked' } : undefined,
  )
  return engine
}
