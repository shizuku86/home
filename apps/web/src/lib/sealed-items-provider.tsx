import { useEffect, useMemo, useRef, useState } from 'react'

import { apiOrigin, authClient } from './auth-client'
import { setItemsRoute } from './items-route'
import type { ItemsRoute } from './items-route'
import { useKeyring } from './keyring'
import { createSealedItems } from './sealed-items'
import type { ItemView, ItemsStore } from './sealed-items'
import { moveItems } from './sealed-items-move'
import type { ItemsMoveState } from './sealed-items-move'

// Where the items (日用品・食品) are (docs/e2ee-design.md stage 8): the
// plaintext API until they move, then the encrypted store, opened with the
// user's keys. The move runs by itself once the keys are open.

interface ItemsVault {
  /** Where the items are, once moved. */
  items?: { audienceId: string; sealedAt: string }
  /** The audience an unfinished move writes to. */
  itemsMove?: { audienceId: string }
  audiences?: Record<string, unknown>
}

async function api(path: string, user: string, init?: RequestInit) {
  return fetch(`${apiOrigin}/api/v1${path}`, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers: { 'X-Expected-User': user, ...init?.headers },
  })
}

async function readState(user: string): Promise<ItemsMoveState> {
  const response = await api('/items/sealed', user)
  if (!response.ok) throw new Error('Failed to read the items state')
  const state = (await response.json()) as Partial<ItemsMoveState> | null
  // Only an answer of this shape: anything else (an older API) is unknown.
  if (
    typeof state?.sealed !== 'boolean' ||
    typeof state.revision !== 'number' ||
    (state.audienceId !== null && typeof state.audienceId !== 'string')
  )
    throw new Error('Unexpected items state')
  return state as ItemsMoveState
}

type MoveStore = ItemsStore & { createAudience: () => Promise<string> }

/** How long to wait before moving again after a failed or raced move. */
const RETRY_MS = 30_000

export function SealedItemsProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const keyring = useKeyring()
  const [server, setServer] = useState<{
    user: string
    state: ItemsMoveState
    /** Read from the server, not assumed: only then is there a move. */
    read: boolean
  }>()
  const [stateRun, setStateRun] = useState(0)
  const [moveRun, setMoveRun] = useState(0)

  const known = server && server.user === userId ? server.state : undefined
  const vault = keyring.vault as ItemsVault | undefined
  // The store is this signed-in user's only (as for the sleep records).
  const store =
    keyring.authUserId === userId
      ? (keyring.store as MoveStore | undefined)
      : undefined
  const audienceId =
    vault?.items?.audienceId ??
    (known?.audienceId && vault?.audiences?.[known.audienceId]
      ? known.audienceId
      : undefined)

  useEffect(() => {
    if (!userId) return
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    readState(userId)
      .then((state) => {
        if (current) setServer({ user: userId, state, read: true })
      })
      // Unknown (offline, an older API): the plaintext API decides, and
      // answers 410 once the items have moved.
      .catch(() => {
        // A state read before stays: only a first answer is assumed.
        if (current)
          setServer((previous) =>
            previous?.user === userId && previous.read
              ? previous
              : {
                  user: userId,
                  state: { sealed: false, audienceId: null, revision: 0 },
                  read: false,
                },
          )
        // Asked again later: the move waits for a real answer.
        if (current)
          timer = setTimeout(() => setStateRun((n) => n + 1), RETRY_MS)
      })
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [userId, stateRun])

  const items = useMemo(
    () =>
      store && audienceId && known?.sealed
        ? createSealedItems({ store, audienceId })
        : undefined,
    [store, audienceId, known?.sealed],
  )

  const target: ItemsRoute | undefined = !userId
    ? { kind: 'server' }
    : !known
      ? undefined
      : !known.sealed
        ? { kind: 'server' }
        : items
          ? { kind: 'sealed', items }
          : keyring.status === 'loading' ||
              (keyring.status === 'unlocked' && !store)
            ? undefined
            : { kind: 'locked' }
  const pending = useRef<{
    promise: Promise<ItemsRoute>
    resolve: (route: ItemsRoute) => void
  }>(undefined)
  if (target) {
    pending.current?.resolve(target)
    pending.current = undefined
    setItemsRoute(target)
  } else {
    if (!pending.current) {
      let resolve: (route: ItemsRoute) => void = () => undefined
      const promise = new Promise<ItemsRoute>((r) => (resolve = r))
      pending.current = { promise, resolve }
    }
    setItemsRoute(pending.current.promise)
  }

  // The move, once the keys are open and the items are still plaintext.
  const needsMove = Boolean(
    userId &&
    store &&
    known &&
    !known.sealed &&
    server?.user === userId &&
    server.read,
  )
  const updateVault = keyring.updateVault
  useEffect(() => {
    if (!needsMove || !userId || !store) return
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    moveItems({
      store,
      state: () => readState(userId),
      page: async (offset) => {
        const response = await api(`/items?limit=100&offset=${offset}`, userId)
        if (!response.ok) throw new Error('Failed to read the items')
        return (await response.json()) as ItemView[]
      },
      audience: async () => {
        const kept = (keyring.vault as ItemsVault | undefined)?.itemsMove
        if (kept) return kept.audienceId
        const created = await store.createAudience()
        const next = (await updateVault((v) => {
          const iv = v as typeof v & ItemsVault
          if (iv.itemsMove) return undefined
          iv.itemsMove = { audienceId: created }
          return iv
        })) as ItemsVault
        return next.itemsMove?.audienceId ?? created
      },
      markSealed: async (move) => {
        const response = await api('/items/sealed', userId, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(move),
        })
        if (response.status === 409) return false
        if (!response.ok) throw new Error('Failed to record the move')
        return true
      },
    })
      .then(async (moved) => {
        await updateVault((v) => {
          const iv = v as typeof v & ItemsVault
          if (iv.items?.audienceId === moved && !iv.itemsMove) return undefined
          iv.items = { audienceId: moved, sealedAt: new Date().toISOString() }
          delete iv.itemsMove
          return iv
        }).catch(() => undefined)
        if (current) setStateRun((n) => n + 1)
      })
      .catch(() => {
        // Raced with a change, offline, or refused: tried again later; the
        // items stay usable in plaintext meanwhile.
        if (current)
          timer = setTimeout(() => {
            setStateRun((n) => n + 1)
            setMoveRun((n) => n + 1)
          }, RETRY_MS)
      })
    return () => {
      current = false
      clearTimeout(timer)
    }
    // `keyring.vault` is read when the move runs, not a reason to run it.
  }, [needsMove, userId, store, updateVault, moveRun])

  return children
}
