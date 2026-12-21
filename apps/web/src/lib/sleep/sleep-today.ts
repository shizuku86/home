import { useEffect, useState } from 'react'

import { sharedChanged } from '../shared-change'
import { sleepCall } from './sleep-route'
import { loadSleepSettings, putSleepSettings } from './sleep-settings'
import type { Pressed, SleepRecord, SleepSettings } from './sleep-types'

/** A user's sleep settings and latest records, as last read. */
export interface SleepToday {
  user: string
  settings: SleepSettings
  recent: SleepRecord[]
}

/**
 * Today's state, shared by the prompt on every page and the sleep page so
 * a press in one shows in the other.
 */
class SleepTodayStore {
  private today: SleepToday | undefined
  private reading: { user: string; promise: Promise<void> } | undefined
  private generation = 0
  private readonly listeners = new Set<() => void>()

  /** The state of `user`, once read. */
  of(user: string | undefined) {
    return user && this.today?.user === user ? this.today : undefined
  }

  /** Calls `listener` on every change until the returned function. */
  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private announce() {
    for (const listener of this.listeners) listener()
  }

  /** Reads the settings and the latest records again. */
  refresh(user: string) {
    if (this.reading?.user === user) return this.reading.promise
    const started = ++this.generation
    const promise = Promise.all([
      loadSleepSettings(),
      sleepCall((engine) => engine.sleeps.list({ limit: 20, offset: 0 })),
    ])
      .then(([settings, recent]) => {
        if (this.generation !== started) return
        this.today = {
          user,
          settings,
          recent: Array.isArray(recent) ? recent : [],
        }
        this.announce()
      })
      // Nothing is asked while the records cannot be read.
      .catch(() => undefined)
      .finally(() => {
        if (this.reading?.promise === promise) this.reading = undefined
      })
    this.reading = { user, promise }
    return promise
  }

  /** On sign-out. */
  forget() {
    this.generation++
    this.today = undefined
    this.reading = undefined
    this.announce()
  }

  /** After a change made elsewhere (the form on the sleep page). */
  invalidate(user: string) {
    sharedChanged()
    this.generation++
    this.reading = undefined
    void this.refresh(user)
  }

  /** Shows saved settings at once. */
  settingsSaved(user: string, settings: SleepSettings) {
    if (this.today?.user === user) {
      this.today = { ...this.today, settings }
      this.announce()
    }
    // A read started before the save would bring the old settings back.
    this.invalidate(user)
  }

  /** Shows a press at once, then reads the records again. */
  notePress(user: string, pressed: Pressed, undone: boolean) {
    sharedChanged()
    this.generation++
    this.reading = undefined
    if (this.today?.user === user) {
      const others = this.today.recent.filter((r) => r.id !== pressed.record.id)
      const record =
        undone && pressed.kind === 'completed'
          ? { ...pressed.record, wokeAt: null }
          : pressed.record
      this.today = {
        ...this.today,
        recent:
          undone && pressed.kind === 'created' ? others : [record, ...others],
      }
      this.announce()
    }
    void this.refresh(user)
  }
}

const store = new SleepTodayStore()

/** Reads the settings and the latest records again. */
export const refreshSleep = (user: string) => store.refresh(user)

/** On sign-out. */
export const forgetSleep = () => store.forget()

/** After a change made elsewhere (the form on the sleep page). */
export const invalidateSleep = (user: string) => store.invalidate(user)

/** Shows a press at once, then reads the records again. */
export const notePress = (user: string, pressed: Pressed, undone = false) =>
  store.notePress(user, pressed, undone)

/** Saves the settings, shown at once on every page. */
export async function saveSleepSettings(user: string, settings: SleepSettings) {
  await putSleepSettings(settings)
  store.settingsSaved(user, settings)
}

/** The settings and latest records of `user`, once read. */
export function useSleepToday(user: string | undefined) {
  const [, rerender] = useState(0)
  useEffect(() => {
    const unsubscribe = store.subscribe(() => rerender((n) => n + 1))
    if (user) void refreshSleep(user)
    return unsubscribe
  }, [user])
  return store.of(user)
}
