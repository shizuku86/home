import { useEffect, useState } from 'react'

import { apiOrigin } from './auth-client'
import { sharedChanged } from './shared-change'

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
  /** Nothing else can be used until the day's sleep is recorded. */
  prompt: boolean
  /** After おやすみ, nothing else can be used until おはよう. */
  bedtimeLock: boolean
}

export const defaultSleepSettings: SleepSettings = {
  dayStartHour: 5,
  prompt: true,
  bedtimeLock: false,
}

/** Where the records are read and written (docs/e2ee-design.md stage 6). */
export type SleepRoute =
  /** The plaintext records API (before the move, or signed out). */
  | { kind: 'server' }
  /** The encrypted records, answered in this tab. */
  | {
      kind: 'sealed'
      request: (
        method: string,
        path: string,
        body?: unknown,
      ) => Promise<{ status: number; json?: unknown }>
      /** GET and PUT `/settings`, kept encrypted too. */
      settings: (
        method: string,
        body?: unknown,
      ) => Promise<{ status: number; json?: unknown }>
    }
  /** Encrypted, and the keys are closed in this tab. */
  | { kind: 'locked' }

let route: Promise<SleepRoute> = Promise.resolve({ kind: 'server' })
/** The route as last set; undefined while it is not known. */
let shown: SleepRoute | undefined = { kind: 'server' }
const routeListeners = new Set<() => void>()

/**
 * Set by the SealedSleepProvider: where the records requests go. A route
 * not known yet (a promise) holds the requests until it is.
 */
export function setSleepRoute(next: SleepRoute | Promise<SleepRoute>) {
  route = Promise.resolve(next)
  const known = next instanceof Promise ? undefined : next
  const same =
    known?.kind === shown?.kind &&
    (known?.kind !== 'sealed' ||
      shown?.kind !== 'sealed' ||
      known.request === shown.request)
  shown = known
  // Set while the provider renders: the pages hear of it right after.
  if (!same)
    queueMicrotask(() => {
      for (const listener of routeListeners) listener()
    })
}

/**
 * Where the records are now ('opening' while not known), so a page reads
 * them again when they move or the keys open.
 */
export function useSleepRoute(): SleepRoute['kind'] | 'opening' {
  const [, rerender] = useState(0)
  useEffect(() => {
    const listener = () => rerender((n) => n + 1)
    routeListeners.add(listener)
    return () => {
      routeListeners.delete(listener)
    }
  }, [])
  return shown?.kind ?? 'opening'
}

/** The keys are closed: the records cannot be read in this tab. */
export class SleepLocked extends Error {
  constructor() {
    super('パスワードを入力すると、睡眠の記録を表示できます。')
  }
}

function failure(status: number) {
  return new Error(
    status === 401
      ? '再度ログインしてください。'
      : status === 400
        ? '少なくとも一方の日時を入力し、両方ある場合は起床を就寝より後にしてください。'
        : status === 404
          ? '記録が見つかりません。一覧を更新してください。'
          : status === 409
            ? '別の画面で記録が変わりました。一覧を更新してください。'
            : status === 410
              ? 'ページを再読み込みしてください。'
              : '通信に失敗しました。もう一度お試しください。',
  )
}

/** How long a request waits for the records to open before failing. */
export const SLEEP_OPEN_TIMEOUT_MS = 20_000

/** The route, or a failure once it has not come for a while. */
async function routeInTime(): Promise<SleepRoute> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      route,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                '睡眠の記録を開けませんでした。ページを再読み込みしてください。',
              ),
            ),
          SLEEP_OPEN_TIMEOUT_MS,
        )
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export async function sleepRequest<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  // The move's state is the server's; the records and the settings go
  // where they are.
  const own = /^\/sealed(\?|$)/.test(path)
  const target = own ? ({ kind: 'server' } as const) : await routeInTime()
  if (target.kind === 'locked') throw new SleepLocked()
  if (target.kind === 'sealed') {
    const settings = /^\/settings(\?|$)/.test(path)
    const body =
      typeof options?.body === 'string' ? JSON.parse(options.body) : undefined
    const result = settings
      ? await target.settings(options?.method ?? 'GET', body)
      : await target.request(options?.method ?? 'GET', path, body)
    if (result.status >= 300) throw failure(result.status)
    return result.json as T
  }
  const response = await fetch(`${apiOrigin}/api/v1/sleep${path}`, {
    ...options,
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers as Record<string, string> | undefined),
    },
  })
  if (!response.ok) throw failure(response.status)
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

/** The day: the longest a night is taken to last. */
const nightLimit = 24 * 3_600_000

/**
 * Whether `wake` (a waking time recorded alone) belongs to `night` (a
 * night without one) recorded just before it.
 */
export function oneNight(night: SleepRecord | undefined, wake: SleepRecord) {
  if (!night?.sleptAt || night.wokeAt || !wake.wokeAt || wake.sleptAt)
    return false
  const gap = Date.parse(wake.wokeAt) - Date.parse(night.sleptAt)
  return gap > 0 && gap < nightLimit
}

/** Puts a waking time recorded alone into the night before it. */
export async function mergeNight(night: SleepRecord, wake: SleepRecord) {
  return sleepRequest<SleepRecord>('/merge', {
    method: 'POST',
    body: JSON.stringify({ nightId: night.id, wakeId: wake.id }),
  })
}

/** What one press did, so it can be taken back. */
export type Pressed =
  | { kind: 'created'; record: SleepRecord }
  | { kind: 'completed'; record: SleepRecord }

/**
 * おはよう: the server ends the latest open night of the past day, or
 * records the waking time alone. It decides, so a page opened before the
 * おやすみ (another device, a tab left open) still ends that night.
 */
export async function goodMorning(now = new Date()): Promise<Pressed> {
  return sleepRequest<Pressed>('/wake', {
    method: 'POST',
    body: JSON.stringify({ wokeAt: now.toISOString() }),
  })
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

/**
 * Settings as given, or nothing that closes the app when they are not
 * readable: a person is never locked out by a broken answer.
 */
function settingsOf(value: unknown): SleepSettings {
  const given = (value ?? {}) as Partial<Record<keyof SleepSettings, unknown>>
  const hour = given.dayStartHour
  if (
    typeof hour !== 'number' ||
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour > 23 ||
    typeof given.prompt !== 'boolean'
  )
    return { ...defaultSleepSettings, prompt: false, bedtimeLock: false }
  return {
    dayStartHour: hour,
    prompt: given.prompt,
    bedtimeLock: given.bedtimeLock === true,
  }
}

export async function loadSleepSettings(init?: RequestInit) {
  return settingsOf(await sleepRequest<unknown>('/settings', init))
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

/**
 * The night that keeps everything else closed until おはよう: the latest
 * record is a night with no waking time, however long ago it began. A
 * おはよう too long after it is recorded on its own and opens the app.
 */
export function lockedNight(state: Today | undefined, now = new Date()) {
  if (!state?.settings.bedtimeLock) return undefined
  const latest = state.recent[0] as SleepRecord | undefined
  return latest?.sleptAt &&
    !latest.wokeAt &&
    Date.parse(latest.sleptAt) <= now.getTime()
    ? latest
    : undefined
}

/** Whether to ask for today's record now. */
export function needsRecord(state: Today | undefined, now = new Date()) {
  return !!state?.settings.prompt && !recordedToday(state, now)
}

/** After a change made elsewhere (the form on the sleep page). */
export function invalidateSleep(user: string) {
  sharedChanged()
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
  sharedChanged()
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

/** `2026-12-03`: a date input's value for the local day of `date`. */
export function dateValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** `07:30`: a time input's value. */
export function timeValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** The local moment of a date and a time input. */
export function joinDateTime(date: string, time: string) {
  const [y, m, d] = date.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const at = new Date(y, m - 1, d, h, min, 0, 0)
  return Number.isFinite(at.getTime()) ? at : undefined
}

/**
 * When a typed time happened. Without a time, now. With the date left as
 * today, a time still to come is taken as yesterday's (23:30 typed in the
 * morning is last night).
 */
export function typedMoment(
  input: { date: string; time: string; dateChanged: boolean },
  now = new Date(),
) {
  if (!input.time) return now
  const at = joinDateTime(input.date, input.time)
  if (!at) return undefined
  if (at > now && !input.dateChanged) at.setDate(at.getDate() - 1)
  return at > now ? undefined : at
}

export interface Night {
  /** The sleep day the night ends in, as `2026-12-03`. */
  day: string
  sleptAt: Date
  wokeAt: Date
  hours: number
}

/** Nights with both times, each counted on the day it ended. */
export function nightsOf(records: SleepInput[], dayStartHour: number) {
  const nights: Night[] = []
  for (const record of records) {
    if (!record.sleptAt || !record.wokeAt) continue
    const sleptAt = new Date(record.sleptAt),
      wokeAt = new Date(record.wokeAt)
    const hours = (wokeAt.getTime() - sleptAt.getTime()) / 3_600_000
    if (!(hours > 0 && hours < 24)) continue
    nights.push({
      day: dateValue(sleepDayStart(wokeAt, dayStartHour)),
      sleptAt,
      wokeAt,
      hours,
    })
  }
  return nights
}

/**
 * The average clock time of `times`, in minutes after midnight, around
 * the clock: 23:00 and 01:00 average to 00:00, 11:30 and 12:30 to 12:00.
 */
export function averageClock(times: Date[]) {
  if (!times.length) return undefined
  // The mean of the times as angles on a 24-hour dial.
  let x = 0,
    y = 0
  for (const t of times) {
    const angle = ((t.getHours() * 60 + t.getMinutes()) / 1440) * 2 * Math.PI
    x += Math.cos(angle)
    y += Math.sin(angle)
  }
  const angle = Math.atan2(y, x)
  return (Math.round((angle / (2 * Math.PI)) * 1440) + 1440) % 1440
}

export function clockText(minutes: number) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}

export function hoursText(hours: number) {
  const total = Math.round(hours * 60)
  return `${Math.floor(total / 60)}時間${String(total % 60).padStart(2, '0')}分`
}
