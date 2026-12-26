import { useEffect, useRef } from 'react'

import { lastRing } from '#/lib/clock/alarm'
import { startChime, stopChime } from '#/lib/clock/chime'
import { clockOf } from '#/lib/clock/clock-data'
import {
  readClock,
  startFirst,
  updateClock,
  useClock,
} from '#/lib/clock/clock-store'
import type { Ringing } from '#/lib/clock/clock-store'
import { isDue } from '#/lib/clock/clock-timer'
import { giveUp } from '#/lib/clock/ring-actions'
import { lastRung, markRung } from '#/lib/clock/rung-alarms'
import { useClockData } from '#/lib/clock/use-clock-data'
import { useClockRereads } from '#/lib/clock/use-clock-rereads'
import { useCoverCount } from '#/lib/cover/cover-count'
import { useNow } from '#/lib/clock/use-now'
import { useKeyring } from '#/lib/keys/keyring-context'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)
/** Rung longer than this, it stops by itself; found later, it is missed. */
const longest = 10 * 60_000

function enqueue(ring: Ringing) {
  updateClock((state) =>
    state.ringing.some((r) => r.key === ring.key)
      ? state
      : { ...state, ringing: [...state.ringing, ring] },
  )
  if (
    typeof Notification !== 'undefined' &&
    Notification.permission === 'granted'
  )
    new Notification(
      ring.kind === 'alarm'
        ? say('ringing-dialog.title')
        : say('ringing-dialog.title-2'),
      {
        body: ring.name || undefined,
        tag: ring.key,
      },
    )
}

/**
 * Sounds the alarms and timers of the vault while the keys are open, on
 * any page (docs/clock-design.md 4.1). Each second it looks for what is
 * due; a timer is checked against the newest vault first, so one stopped
 * on another device does not ring here.
 */
export function ClockWatcher({
  RingingWindow,
}: {
  /** What shows the one sounding: the current UI's window or the new one's. */
  RingingWindow: React.ComponentType<{ ring: Ringing | undefined }>
}) {
  const { open, user, clock, change, reread } = useClockData()
  const { readVault } = useKeyring()
  const { ringing, snoozed } = useClock()
  const covers = useCoverCount()
  const busy = open && (clock.timers.length > 0 || clock.alarms.length > 0)
  const now = useNow(busy || ringing.length ? 'second' : 'still')
  const checking = useRef(new Set<string>())

  useClockRereads(busy, reread)

  useEffect(() => {
    if (!open || !user) return
    const ids = clock.alarms.map((alarm) => alarm.id)
    for (const alarm of clock.alarms) {
      const at = lastRing(alarm, now)
      if (at === undefined || at <= lastRung(user, alarm.id)) continue
      markRung(user, alarm.id, at, ids)
      const ring: Ringing = {
        key: `alarm:${alarm.id}:${at}`,
        kind: 'alarm',
        id: alarm.id,
        name: alarm.name,
        sound: alarm.sound,
        snoozeMinutes: alarm.snoozeMinutes,
        once: alarm.days.length === 0,
        due: at,
        startedAt: null,
      }
      if (now - at >= longest)
        updateClock((state) => ({
          ...state,
          missed: [...state.missed, { key: ring.key, name: alarm.name, at }],
        }))
      else enqueue(ring)
    }
    for (const [id, until] of Object.entries(snoozed)) {
      const alarm = clock.alarms.find((a) => a.id === id)
      if (until > now) continue
      updateClock((state) => {
        const { [id]: _, ...rest } = state.snoozed
        return { ...state, snoozed: rest }
      })
      if (alarm)
        enqueue({
          key: `snooze:${id}:${until}`,
          kind: 'alarm',
          id,
          name: alarm.name,
          sound: alarm.sound,
          snoozeMinutes: alarm.snoozeMinutes,
          once: alarm.days.length === 0,
          due: until,
          startedAt: null,
        })
    }
    for (const timer of clock.timers) {
      if (!isDue(timer, now) || timer.endsAt === null) continue
      const key = `timer:${timer.id}:${timer.endsAt}`
      if (checking.current.has(key)) continue
      checking.current.add(key)
      const endsAt = timer.endsAt
      void reread()
        .catch(() => undefined)
        .finally(() => {
          const fresh = clockOf(readVault())
          const still = fresh.timers.find(
            (t) => t.id === timer.id && t.endsAt === endsAt,
          )
          if (!still) return
          if (Date.now() - endsAt >= longest) {
            // Found long after it ended (the tab was asleep): told, not rung.
            updateClock((state) => ({
              ...state,
              missed: [
                ...state.missed,
                {
                  key,
                  name: timer.name || say('ringing-dialog.title-2'),
                  at: endsAt,
                },
              ],
            }))
            change((data) => {
              const timers = data.timers.filter((t) => t.id !== timer.id)
              return timers.length === data.timers.length
                ? undefined
                : { ...data, timers }
            }).catch(() => undefined)
            return
          }
          enqueue({
            key,
            kind: 'timer',
            id: timer.id,
            name: timer.name,
            sound: 'beep',
            snoozeMinutes: 0,
            once: false,
            due: endsAt,
            startedAt: null,
          })
        })
    }
  }, [open, user, clock, snoozed, now, reread, readVault, change])

  // Rung too long: stops by itself.
  const first = ringing.at(0)
  useEffect(() => {
    if (!first) return
    if (first.startedAt === null)
      updateClock((state) => startFirst(state, Date.now()))
    else if (now - first.startedAt >= longest)
      giveUp(first, change).catch(() => undefined)
  }, [first, now, change])

  const sound = first?.sound
  useEffect(() => {
    if (!sound) return
    startChime(sound)
    return stopChime
  }, [sound, first?.key])

  // Locked or signed out: nothing sounds from before.
  useEffect(() => {
    if (!open && readClock().ringing.length)
      updateClock((state) => ({ ...state, ringing: [] }))
  }, [open])

  // Opened again over a cover that has just opened (lib/cover/cover-count).
  return <RingingWindow key={covers} ring={open ? first : undefined} />
}
