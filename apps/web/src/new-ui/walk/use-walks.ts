import { useEffect, useRef } from 'react'

import { useHealthRecords } from '#/components/records/use-health-records'
import { useNow } from '#/lib/clock/use-now'
import { morningOf } from '#/lib/routine/routine-morning'
import { sleepRoute } from '#/lib/sleep/sleep-route'
import type { SleepEngine } from '#/lib/sleep/sleep-types'
import { dayOfWalk, isOut } from '#/lib/walk/walks'

import { textOf } from '#/lib/text/text'
import walkText from '#/text/walk.gen'

const say = textOf(walkText)

const pick = (engine: SleepEngine) => engine

async function load(engine: SleepEngine) {
  const [walks, settings] = await Promise.all([
    engine.walks.list(),
    engine.settings.get(),
  ])
  return { walks, dayStartHour: settings.dayStartHour }
}

/** The walks, the one being walked and today's, and the changes to them. */
export function useWalks() {
  const status = sleepRoute.useStatus()
  const { data, busy, change, reload, ...said } = useHealthRecords({
    pick,
    load,
  })
  const now = useNow('second')
  // Come back to: another device may have set out, or come back.
  const again = useRef(() => {})
  again.current = () => {
    if (!busy) void reload()
  }
  useEffect(() => {
    const shown = () => {
      if (document.visibilityState === 'visible') again.current()
    }
    document.addEventListener('visibilitychange', shown)
    return () => document.removeEventListener('visibilitychange', shown)
  }, [])

  const day = data && morningOf(new Date(now), data.dayStartHour)
  return {
    ...said,
    status,
    now,
    busy,
    change,
    records: data && {
      ...data,
      day: day!,
      out: data.walks.find((walk) => isOut(walk, now)),
      today: data.walks.filter(
        (walk) => dayOfWalk(walk, data.dayStartHour) === day,
      ),
    },
    start: () =>
      change((engine) => engine.walks.start(), { failed: say('failed') }),
    end: (id: string) =>
      change((engine) => engine.walks.end(id), { failed: say('failed') }),
  }
}

export type Walks = ReturnType<typeof useWalks>
