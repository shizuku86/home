import { useEffect, useState } from 'react'

import { myProfile } from './profile-api'
import type { Profile } from './profile-api'

// The signed-in user's own profile, shared by the account menu and the
// profile page so a change shows everywhere at once.
let mine: { user: string; profile: Profile } | undefined
// Bumped by every save and sign-out: a read started before it is stale.
let generation = 0
let reading: Promise<void> | undefined
const listeners = new Set<() => void>()

function announce() {
  for (const listener of listeners) listener()
}

/** The profile as last read or saved, if it is this user's. */
export function knownProfile(user: string | undefined) {
  return user && mine?.user === user ? mine.profile : undefined
}

/** Called after the profile page saves, so the menu follows at once. */
export function rememberProfile(profile: Profile) {
  generation++
  mine = { user: profile.id, profile }
  announce()
}

/** On sign-out: the next account starts from nothing. */
export function forgetProfile() {
  generation++
  mine = undefined
  reading = undefined
  announce()
}

/** Reads the profile again; a save made meanwhile wins. */
export function refreshProfile(user: string) {
  if (reading) return reading
  const started = generation
  const promise = myProfile()
    .then((profile) => {
      if (generation === started && profile.id === user) {
        mine = { user, profile }
        announce()
      }
    })
    // The menu falls back to the session's name; opening it retries.
    .catch(() => undefined)
    .finally(() => {
      if (reading === promise) reading = undefined
    })
  reading = promise
  return promise
}

/** The signed-in user's profile, read when the page shows it. */
export function useMyProfile(user: string | undefined) {
  const [, rerender] = useState(0)
  useEffect(() => {
    const listener = () => rerender((n) => n + 1)
    listeners.add(listener)
    if (user) void refreshProfile(user)
    return () => {
      listeners.delete(listener)
    }
  }, [user])
  return knownProfile(user)
}
