import { useEffect, useMemo, useRef, useState } from 'react'

import { apiOrigin, authClient } from './auth-client'
import { useKeyring } from './keyring'
import { createSealedSleep } from './sealed-sleep'
import type { SleepStore, SleepView } from './sealed-sleep'
import { createSealedSleepSettings } from './sealed-sleep-settings'
import type { SettingsStore } from './sealed-sleep-settings'
import { moveSleep } from './sealed-sleep-move'
import type { SleepMoveState } from './sealed-sleep-move'
import { invalidateSleep, setSleepRoute } from './sleep'
import type { SleepRoute } from './sleep'

// Where the sleep records are (docs/e2ee-design.md stage 6): the plaintext
// records API until they move, then the encrypted store, opened with the
// user's keys. The move runs by itself once the keys are open. Pages send
// their requests through `sleepRequest`, which this provider points at
// whichever holds the records.

/** What this user's vault keeps for the sleep records. */
interface SleepVault {
  /** Where the records are, once moved. */
  sleep?: { audienceId: string; sealedAt: string }
  /** The audience an unfinished move writes to. */
  sleepMove?: { audienceId: string }
  /** The audiences this user owns (the store keeps their keys here). */
  audiences?: Record<string, unknown>
}

async function sleepApi(path: string, init?: RequestInit) {
  return fetch(`${apiOrigin}/api/v1/sleep${path}`, {
    credentials: 'include',
    cache: 'no-store',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
}

async function readState(user: string): Promise<SleepMoveState> {
  const response = await sleepApi('/sealed', {
    headers: { 'X-Expected-User': user },
  })
  if (!response.ok) throw new Error('Failed to read the sleep records state')
  return (await response.json()) as SleepMoveState
}

/** The store's parts the move uses besides the records. */
type MoveStore = SleepStore &
  SettingsStore & { createAudience: () => Promise<string> }

/** How long to wait before moving again after a failed or raced move. */
const RETRY_MS = 30_000

export function SealedSleepProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const session = authClient.useSession()
  const userId = session.data?.user.id
  const keyring = useKeyring()
  const [server, setServer] = useState<{
    user: string
    state: SleepMoveState
  }>()
  /** Raised to read the server's state again (after a move). */
  const [stateRun, setStateRun] = useState(0)
  /** Raised to try a failed move again. */
  const [moveRun, setMoveRun] = useState(0)

  const known = server && server.user === userId ? server.state : undefined
  const vault = keyring.vault as SleepVault | undefined
  // The store is this signed-in user's only: one left from another sign-in
  // must not read or write their records.
  const store =
    keyring.authUserId === userId
      ? (keyring.store as MoveStore | undefined)
      : undefined
  // The vault says where the records are. Should the move have stopped
  // after the server recorded it but before the vault did, the server's
  // record is taken only if it names an audience this user created.
  const audienceId =
    vault?.sleep?.audienceId ??
    (known?.audienceId && vault?.audiences?.[known.audienceId]
      ? known.audienceId
      : undefined)

  useEffect(() => {
    if (!userId) return
    let current = true
    readState(userId)
      .then((state) => {
        if (current) setServer({ user: userId, state })
      })
      // Unknown (offline, an older API): the plaintext API decides, and
      // answers 410 once the records have moved.
      .catch(() => {
        if (current)
          setServer({
            user: userId,
            state: {
              sealed: false,
              audienceId: null,
              count: 0,
              latest: 0,
              revision: 0,
            },
          })
      })
    return () => {
      current = false
    }
  }, [userId, stateRun])

  const engine = useMemo(
    () =>
      store && audienceId && known?.sealed && userId
        ? {
            records: createSealedSleep({ store, audienceId }),
            settings: createSealedSleepSettings({
              store,
              audienceId,
              legacy: {
                // Both name this tab's user: settings read for another
                // user (signed in meanwhile) are never stored here.
                read: async () => {
                  const response = await sleepApi('/settings', {
                    headers: { 'X-Expected-User': userId },
                  })
                  if (!response.ok)
                    throw new Error('Failed to read the sleep settings')
                  return response.json()
                },
                forget: async () => {
                  const response = await sleepApi('/settings', {
                    method: 'DELETE',
                    headers: { 'X-Expected-User': userId },
                  })
                  if (!response.ok)
                    throw new Error('Failed to delete the sleep settings')
                },
              },
            }),
          }
        : undefined,
    [store, audienceId, known?.sealed, userId],
  )

  // Where `sleepRequest` sends the records requests. Set while rendering,
  // so the pages below already send to it; a route not known yet holds the
  // requests until it is.
  const target: SleepRoute | undefined = !userId
    ? { kind: 'server' }
    : !known
      ? undefined
      : !known.sealed
        ? { kind: 'server' }
        : engine
          ? {
              kind: 'sealed',
              request: engine.records.request,
              settings: engine.settings.request,
            }
          : // Opening: the keys are being read, or the store built.
            keyring.status === 'loading' ||
              (keyring.status === 'unlocked' && !store)
            ? undefined
            : { kind: 'locked' }
  // Requests sent while the route is not known wait for the one that comes.
  const pending = useRef<{
    promise: Promise<SleepRoute>
    resolve: (route: SleepRoute) => void
  }>(undefined)
  if (target) {
    pending.current?.resolve(target)
    pending.current = undefined
    setSleepRoute(target)
  } else {
    if (!pending.current) {
      let resolve: (route: SleepRoute) => void = () => undefined
      const promise = new Promise<SleepRoute>((r) => (resolve = r))
      pending.current = { promise, resolve }
    }
    setSleepRoute(pending.current.promise)
  }

  // The records just moved here (or the keys just opened): the prompt and
  // the pages read them again from where they are now.
  const kind = target?.kind
  useEffect(() => {
    if (userId && kind) invalidateSleep(userId)
  }, [userId, kind, engine])

  // The move, once the keys are open and the records are still plaintext.
  const needsMove = Boolean(userId && store && known && !known.sealed)
  const updateVault = keyring.updateVault
  useEffect(() => {
    if (!needsMove || !userId || !store) return
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    moveSleep({
      store,
      state: () => readState(userId),
      page: async (offset) => {
        const response = await sleepApi(`?limit=100&offset=${offset}`, {
          headers: { 'X-Expected-User': userId },
        })
        if (!response.ok) throw new Error('Failed to read the sleep records')
        return (await response.json()) as SleepView[]
      },
      audience: async () => {
        const kept = (keyring.vault as SleepVault | undefined)?.sleepMove
        if (kept) return kept.audienceId
        const created = await store.createAudience()
        const next = (await updateVault((v) => {
          const sv = v as typeof v & SleepVault
          if (sv.sleepMove) return undefined
          sv.sleepMove = { audienceId: created }
          return sv
        })) as SleepVault
        return next.sleepMove?.audienceId ?? created
      },
      markSealed: async (move) => {
        const response = await sleepApi('/sealed', {
          method: 'POST',
          headers: { 'X-Expected-User': userId },
          body: JSON.stringify(move),
        })
        if (response.status === 409) return false
        if (!response.ok) throw new Error('Failed to record the move')
        return true
      },
    })
      .then(async (moved) => {
        // The vault next; if that fails, the server's record still opens
        // the records (an audience this user created).
        await updateVault((v) => {
          const sv = v as typeof v & SleepVault
          if (sv.sleep?.audienceId === moved && !sv.sleepMove) return undefined
          sv.sleep = { audienceId: moved, sealedAt: new Date().toISOString() }
          delete sv.sleepMove
          return sv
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
  }, [needsMove, userId, store, updateVault, moveRun])

  return children
}
