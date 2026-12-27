import { useEffect, useMemo, useRef } from 'react'

import { useHealthRecords } from '#/components/records/use-health-records'
import { useSpaceRecords } from '#/components/records/use-space-records'
import { authClient } from '#/lib/auth-client'
import { healthRecordsOf, mealRecordsOf } from '#/lib/calendar/life-records'
import type { HealthSources } from '#/lib/calendar/life-records'
import { foodRoute } from '#/lib/food'
import type { SealedFood } from '#/lib/sealed-food'
import type { ListPage } from '#/lib/sealed-records/list-page'
import { sleepRoute } from '#/lib/sleep/sleep-route'
import { useSleepToday } from '#/lib/sleep/sleep-today'
import type { SleepEngine } from '#/lib/sleep/sleep-types'

/** A diary goes back as far as its records do. */
const every: ListPage = { limit: Infinity, offset: 0 }

const pickHealth = (engine: SleepEngine) => engine
const pickFood = (food: SealedFood) => food

async function loadHealth(engine: SleepEngine): Promise<HealthSources> {
  const [sleeps, settings, steps, days, chores, cleaned, weights] =
    await Promise.all([
      engine.sleeps.list(every),
      engine.settings.get(),
      engine.routine.steps(),
      engine.routine.days(),
      engine.cleaning.chores(),
      engine.cleaning.days(),
      engine.weights.list(),
    ])
  return {
    sleeps,
    dayStartHour: settings.dayStartHour,
    steps,
    days,
    chores,
    cleaned,
    weights,
  }
}

const loadMeals = (food: SealedFood) => food.list('meals', every)

/**
 * What was done, from the records of 生活 (read only): `now` is for a
 * sleep still going on. Those read are shown while others load or fail.
 */
export function useLifeRecords(now: Date) {
  const health = useHealthRecords({ pick: pickHealth, load: loadHealth })
  const food = useSpaceRecords({
    route: foodRoute,
    pick: pickFood,
    load: loadMeals,
  })
  // おはよう pressed on the prompt over this page: read again.
  const user = authClient.useSession().data?.user.id
  const today = useSleepToday(user)
  const seen = useRef(today)
  const { reload } = health
  useEffect(() => {
    if (seen.current && today && seen.current !== today) void reload()
    seen.current = today
  }, [today, reload])

  const records = useMemo(
    () => [
      ...(health.data ? healthRecordsOf(health.data, now) : []),
      ...(food.data ? mealRecordsOf(food.data) : []),
    ],
    [health.data, food.data, now],
  )
  const error = health.error || food.error
  // One that stays closed is not waited for: the rest is shown.
  const healthStatus = sleepRoute.useStatus()
  const foodStatus = foodRoute.useStatus()
  const waiting =
    (!health.data && healthStatus !== 'locked') ||
    (!food.data && foodStatus !== 'locked')
  return {
    records,
    error,
    loading: !error && waiting,
  }
}
