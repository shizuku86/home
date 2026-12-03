import { useEffect, useState } from 'react'

import { apiOrigin } from './auth-client'

// Sleep records, the one-press おはよう／おやすみ, and the sleep day that
// starts at a chosen hour (05:00 by default) instead of midnight.

export interface SleepInput {
  sleptAt: string | null
  wokeAt: string | null
}
export interface SleepRecord extends SleepInput {
  id: string
  /** Sent back with a change, so one made elsewhere is not overwritten. */
  updatedAt?: string
}
export interface SleepSettings {
  dayStartHour: number
  prompt: boolean
}

export const defaultSleepSettings: SleepSettings = {
  dayStartHour: 5,
  prompt: true,
}

export async function sleepRequest<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(`${apiOrigin}/api/v1/sleep${path}`, {
    ...options,
    credentials: 'include',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
  })
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? '再度ログインしてください。'
        : response.status === 400
          ? '少なくとも一方の日時を入力し、両方ある場合は起床を就寝より後にしてください。'
          : response.status === 404
            ? '記録が見つかりません。一覧を更新してください。'
            : response.status === 409
              ? '別の画面で記録が変わりました。一覧を更新してください。'
              : '通信に失敗しました。もう一度お試しください。',
    )
  return (response.status === 204 ? undefined : await response.json()) as T
}

/** When the sleep day holding `now` began. */
export function sleepDayStart(now: Date, dayStartHour: number) {
  const start = new Date(now)
  start.setHours(dayStartHour, 0, 0, 0)
  if (start > now) start.setDate(start.getDate() - 1)
  return start
}

/** When the sleep day beginning at `start` ends (a local date step). */
export function sleepDayEnd(start: Date) {
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  end.setHours(start.getHours(), 0, 0, 0)
  return end
}

/** Whether anything is recorded within the sleep day that began at `start`. */
export function recordedSince(records: SleepRecord[], start: Date) {
  const from = start.getTime(),
    to = sleepDayEnd(start).getTime()
  return records.some((record) =>
    [record.sleptAt, record.wokeAt].some((time) => {
      if (time === null) return false
      const at = Date.parse(time)
      return at >= from && at < to
    }),
  )
}

/** The latest night of the past day still waiting for its waking time. */
export function openNight(records: SleepRecord[], now: Date) {
  let found: SleepRecord | undefined
  for (const record of records) {
    if (!record.sleptAt || record.wokeAt) continue
    const slept = Date.parse(record.sleptAt)
    const hours = (now.getTime() - slept) / 3_600_000
    if (hours <= 0 || hours >= 24) continue
    if (!found || slept > Date.parse(found.sleptAt!)) found = record
  }
  return found
}

/** What one press did, so it can be taken back. */
export type Pressed =
  | { kind: 'created'; record: SleepRecord }
  | { kind: 'completed'; record: SleepRecord }

/**
 * おはよう: completes last night's record when there is one, otherwise
 * records the waking time alone.
 */
export async function goodMorning(
  records: SleepRecord[],
  now = new Date(),
): Promise<Pressed> {
  const night = openNight(records, now)
  const wokeAt = now.toISOString()
  if (night)
    return {
      kind: 'completed',
      record: await sleepRequest<SleepRecord>(
        `/${encodeURIComponent(night.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            sleptAt: night.sleptAt,
            wokeAt,
            expectedUpdatedAt: night.updatedAt,
          }),
        },
      ),
    }
  return {
    kind: 'created',
    record: await sleepRequest<SleepRecord>('', {
      method: 'POST',
      body: JSON.stringify({ sleptAt: null, wokeAt }),
    }),
  }
}

/** おやすみ: a new night that おはよう completes. */
export async function goodNight(now = new Date()): Promise<Pressed> {
  return {
    kind: 'created',
    record: await sleepRequest<SleepRecord>('', {
      method: 'POST',
      body: JSON.stringify({ sleptAt: now.toISOString(), wokeAt: null }),
    }),
  }
}

/** Takes back one press. */
export async function undoPress(pressed: Pressed) {
  // Only the record as the press left it: a change made since stays.
  const { id, updatedAt, sleptAt } = pressed.record
  const path = `/${encodeURIComponent(id)}`
  if (pressed.kind === 'created')
    await sleepRequest<undefined>(
      updatedAt
        ? `${path}?expectedUpdatedAt=${encodeURIComponent(updatedAt)}`
        : path,
      { method: 'DELETE' },
    )
  else
    await sleepRequest<SleepRecord>(path, {
      method: 'PATCH',
      body: JSON.stringify({
        sleptAt,
        wokeAt: null,
        expectedUpdatedAt: updatedAt,
      }),
    })
}

function settingsOf(value: unknown): SleepSettings {
  const given = value as Partial<SleepSettings> | null
  return typeof given?.dayStartHour === 'number' &&
    typeof given.prompt === 'boolean'
    ? { dayStartHour: given.dayStartHour, prompt: given.prompt }
    : defaultSleepSettings
}

export async function loadSleepSettings() {
  return settingsOf(await sleepRequest<unknown>('/settings'))
}

export async function saveSleepSettings(user: string, settings: SleepSettings) {
  await sleepRequest<SleepSettings>('/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  })
  if (today?.user === user) {
    today = { ...today, settings }
    announce()
  }
  // A read started before the save would bring the old settings back.
  invalidateSleep(user)
}

// Today's state, shared by the prompt on every page and the sleep page so
// a press in one shows in the other.
interface Today {
  user: string
  settings: SleepSettings
  recent: SleepRecord[]
}
let today: Today | undefined
let reading: { user: string; promise: Promise<void> } | undefined
let generation = 0
const listeners = new Set<() => void>()

function announce() {
  for (const listener of listeners) listener()
}

/** Reads the settings and the latest records again. */
export function refreshSleep(user: string) {
  if (reading?.user === user) return reading.promise
  const started = ++generation
  const promise = Promise.all([
    loadSleepSettings(),
    sleepRequest<SleepRecord[]>('?limit=20'),
  ])
    .then(([settings, recent]) => {
      if (generation !== started) return
      today = { user, settings, recent: Array.isArray(recent) ? recent : [] }
      announce()
    })
    // Nothing is asked while the records cannot be read.
    .catch(() => undefined)
    .finally(() => {
      if (reading?.promise === promise) reading = undefined
    })
  reading = { user, promise }
  return promise
}

/** On sign-out. */
export function forgetSleep() {
  generation++
  today = undefined
  reading = undefined
  announce()
}

/** The settings and latest records of `user`, once read. */
export function useSleepToday(user: string | undefined) {
  const [, rerender] = useState(0)
  useEffect(() => {
    const listener = () => rerender((n) => n + 1)
    listeners.add(listener)
    if (user) void refreshSleep(user)
    return () => {
      listeners.delete(listener)
    }
  }, [user])
  return user && today?.user === user ? today : undefined
}

/** Whether anything is recorded for the sleep day holding `now`. */
export function recordedToday(state: Today, now = new Date()) {
  return recordedSince(
    state.recent,
    sleepDayStart(now, state.settings.dayStartHour),
  )
}

/** Whether to ask for today's record now. */
export function needsRecord(state: Today | undefined, now = new Date()) {
  return !!state?.settings.prompt && !recordedToday(state, now)
}

/** After a change made elsewhere (the form on the sleep page). */
export function invalidateSleep(user: string) {
  generation++
  reading = undefined
  void refreshSleep(user)
}

/** Mornings say おはよう first; afternoons and nights おやすみ. */
export function morning(now: Date, dayStartHour: number) {
  const hours =
    (now.getTime() - sleepDayStart(now, dayStartHour).getTime()) / 3_600_000
  return hours < 10
}

/** Shows a press at once, then reads the records again. */
export function notePress(user: string, pressed: Pressed, undone = false) {
  generation++
  reading = undefined
  if (today?.user === user) {
    const others = today.recent.filter((r) => r.id !== pressed.record.id)
    const record =
      undone && pressed.kind === 'completed'
        ? { ...pressed.record, wokeAt: null }
        : pressed.record
    today = {
      ...today,
      recent:
        undone && pressed.kind === 'created' ? others : [record, ...others],
    }
    announce()
  }
  void refreshSleep(user)
}

const laterKey = (user: string) => `sleep-later:${user}`

/** 「あとで」: not asked again until the next sleep day. */
export function askLater(user: string, dayStart: Date) {
  try {
    localStorage.setItem(laterKey(user), dayStart.toISOString())
  } catch {
    // Asked again on the next page instead.
  }
  announce()
}

export function askedLater(user: string, dayStart: Date) {
  try {
    return localStorage.getItem(laterKey(user)) === dayStart.toISOString()
  } catch {
    return false
  }
}
