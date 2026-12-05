import { useEffect, useMemo, useRef, useState } from 'react'

import { apiOrigin, authClient } from './auth-client'
import { loadCrypto } from './crypto'
import { setFoodRoute } from './food'
import type { FoodRoute } from './food'
import { useKeyring } from './keyring'
import { createSealedFood, photoCipher } from './sealed-food'
import type { FoodBlobs, FoodStore, PhotoCipher } from './sealed-food'
import { moveFood } from './sealed-food-move'
import type { FoodMoveState, PlainFood } from './sealed-food-move'

// Where the meal and cooking records are (docs/e2ee-design.md stage 7):
// the plaintext API until they move, then the encrypted store, opened with
// the user's keys. The move runs by itself once the keys are open.

interface FoodVault {
  /** Where the records are, once moved. */
  food?: { audienceId: string; sealedAt: string }
  /** The audience an unfinished move writes to. */
  foodMove?: { audienceId: string }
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

async function readState(user: string): Promise<FoodMoveState> {
  const response = await api('/food/sealed', user)
  if (!response.ok) throw new Error('Failed to read the food records state')
  const state = (await response.json()) as Partial<FoodMoveState> | null
  // Only an answer of this shape: anything else (an older API) is unknown.
  if (
    typeof state?.sealed !== 'boolean' ||
    typeof state.revision !== 'number' ||
    typeof state.finished !== 'boolean' ||
    (state.audienceId !== null && typeof state.audienceId !== 'string')
  )
    throw new Error('Unexpected food records state')
  return state as FoodMoveState
}

function blobsFor(user: string): FoodBlobs {
  const path = (id: string) => `/blobs/${encodeURIComponent(id)}`
  return {
    put: async (id, bytes) => {
      const response = await api(path(id), user, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: bytes as BodyInit,
      })
      if (!response.ok) throw new Error('Failed to send a photo')
    },
    get: async (id) => {
      // Never changes: the browser may keep it (the API says so).
      const response = await fetch(`${apiOrigin}/api/v1${path(id)}`, {
        credentials: 'include',
      })
      if (!response.ok) throw new Error('Failed to read a photo')
      return new Uint8Array(await response.arrayBuffer())
    },
    remove: async (id) => {
      const response = await api(path(id), user, { method: 'DELETE' })
      if (!response.ok) throw new Error('Failed to remove a photo')
    },
  }
}

type MoveStore = FoodStore & { createAudience: () => Promise<string> }

/** How long to wait before moving again after a failed or raced move. */
const RETRY_MS = 30_000

export function SealedFoodProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const keyring = useKeyring()
  const [server, setServer] = useState<{
    user: string
    state: FoodMoveState
    /** Read from the server, not assumed: only then is there a move. */
    read: boolean
  }>()
  const [stateRun, setStateRun] = useState(0)
  const [moveRun, setMoveRun] = useState(0)
  const [cipher, setCipher] = useState<PhotoCipher>()

  const known = server && server.user === userId ? server.state : undefined
  const vault = keyring.vault as FoodVault | undefined
  // The store is this signed-in user's only (as for the sleep records).
  const store =
    keyring.authUserId === userId
      ? (keyring.store as MoveStore | undefined)
      : undefined
  const audienceId =
    vault?.food?.audienceId ??
    (known?.audienceId && vault?.audiences?.[known.audienceId]
      ? known.audienceId
      : undefined)

  useEffect(() => {
    if (!store || cipher) return
    let current = true
    void loadCrypto().then(({ sodium }) => {
      if (current) setCipher(photoCipher(sodium))
    })
    return () => {
      current = false
    }
  }, [store, cipher])

  useEffect(() => {
    if (!userId) return
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    readState(userId)
      .then((state) => {
        if (current) setServer({ user: userId, state, read: true })
      })
      // Unknown (offline, an older API): the plaintext API decides, and
      // answers 410 once the records have moved.
      .catch(() => {
        // A state read before stays: only a first answer is assumed.
        if (current)
          setServer((previous) =>
            previous?.user === userId && previous.read
              ? previous
              : {
                  user: userId,
                  state: {
                    sealed: false,
                    audienceId: null,
                    revision: 0,
                    finished: false,
                  },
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

  const food = useMemo(
    () =>
      store && cipher && userId && audienceId && known?.sealed
        ? createSealedFood({
            store,
            audienceId,
            cipher,
            blobs: blobsFor(userId),
          })
        : undefined,
    [store, cipher, userId, audienceId, known?.sealed],
  )

  const target: FoodRoute | undefined = !userId
    ? { kind: 'server' }
    : !known
      ? undefined
      : !known.sealed
        ? { kind: 'server' }
        : food
          ? { kind: 'sealed', food }
          : keyring.status === 'loading' ||
              (keyring.status === 'unlocked' && (!store || !cipher))
            ? undefined
            : { kind: 'locked' }
  const pending = useRef<{
    promise: Promise<FoodRoute>
    resolve: (route: FoodRoute) => void
  }>(undefined)
  if (target) {
    pending.current?.resolve(target)
    pending.current = undefined
    setFoodRoute(target)
  } else {
    if (!pending.current) {
      let resolve: (route: FoodRoute) => void = () => undefined
      const promise = new Promise<FoodRoute>((r) => (resolve = r))
      pending.current = { promise, resolve }
    }
    setFoodRoute(pending.current.promise)
  }

  // The move, once the keys are open and the records are still plaintext.
  const needsMove = Boolean(
    userId &&
    store &&
    cipher &&
    known &&
    !known.finished &&
    server?.user === userId &&
    server.read,
  )
  const updateVault = keyring.updateVault
  useEffect(() => {
    if (!needsMove || !userId || !store || !cipher) return
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    moveFood({
      store,
      cipher,
      blobs: blobsFor(userId),
      state: () => readState(userId),
      page: async (kind, offset) => {
        const response = await api(
          `/${kind}?limit=100&offset=${offset}`,
          userId,
        )
        if (!response.ok) throw new Error('Failed to read the records')
        return (await response.json()) as PlainFood[]
      },
      photo: async (id) => {
        const response = await api(`/photos/${encodeURIComponent(id)}`, userId)
        if (!response.ok) throw new Error('Failed to read a photo')
        return {
          bytes: new Uint8Array(await response.arrayBuffer()),
          type: response.headers.get('Content-Type') ?? '',
        }
      },
      audience: async () => {
        const kept = (keyring.vault as FoodVault | undefined)?.foodMove
        if (kept) return kept.audienceId
        const created = await store.createAudience()
        const next = (await updateVault((v) => {
          const fv = v as typeof v & FoodVault
          if (fv.foodMove) return undefined
          fv.foodMove = { audienceId: created }
          return fv
        })) as FoodVault
        return next.foodMove?.audienceId ?? created
      },
      markSealed: async (move) => {
        const response = await api('/food/sealed', userId, {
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
          const fv = v as typeof v & FoodVault
          if (fv.food?.audienceId === moved && !fv.foodMove) return undefined
          fv.food = { audienceId: moved, sealedAt: new Date().toISOString() }
          delete fv.foodMove
          return fv
        }).catch(() => undefined)
        if (current) setStateRun((n) => n + 1)
      })
      .catch(() => {
        // Raced with a change, offline, or refused: tried again later; the
        // records stay usable in plaintext meanwhile.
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
  }, [needsMove, userId, store, cipher, updateVault, moveRun])

  return children
}
