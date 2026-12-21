import { useEffect, useSyncExternalStore } from 'react'

import { fetchControl, putControl, releaseControl } from './control-api'
import type { Control } from './control-api'

// The devices' hold as last read, shared by the page and the Windows
// app's bridge, so a press shows at once in both. One user's: another
// user's read is dropped.

interface Held {
  user: string
  control: Control
}

let held: Held | undefined
const listeners = new Set<() => void>()

function keep(user: string, control: Control) {
  // An older answer arriving late does not undo a newer one.
  if (held?.user === user && held.control.changedAt > control.changedAt) return
  held = { user, control }
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Reads the hold again (a failure keeps the last one). */
export async function refreshControl(user: string) {
  keep(user, await fetchControl())
}

/** 制御する / 解除する: holds or frees the devices. */
export async function changeControl(user: string, controlled: boolean) {
  keep(user, await putControl(user, controlled))
}

/** 解除する on a covering screen: frees the hold it covered for only. */
export async function releaseControlOf(user: string, changedAt: number) {
  keep(user, await releaseControl(user, changedAt))
}

/** The user's hold as last read (undefined until read), read on mount. */
export function useControl(user: string | undefined) {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => held,
    () => undefined,
  )
  useEffect(() => {
    if (user) refreshControl(user).catch(() => undefined)
  }, [user])
  return user && snapshot?.user === user ? snapshot.control : undefined
}
