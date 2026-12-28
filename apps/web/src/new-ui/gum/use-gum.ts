import { useCallback, useEffect, useRef, useState } from 'react'

import { useNow } from '#/lib/clock/use-now'
import { errorText } from '#/lib/error-text'
import { foodRoute } from '#/lib/food'
import { foodChanged, onFoodChanged } from '#/lib/food/food-changed'
import type { FoodView } from '#/lib/food/food-types'
import { gumState } from '#/lib/gum/gum'
import { morningOf } from '#/lib/routine/routine-morning'
import type { SealedFood } from '#/lib/sealed-food'
import { sleepRoute } from '#/lib/sleep/sleep-route'

import { textOf } from '#/lib/text/text'
import gumText from '#/text/gum.gen'

const say = textOf(gumText)

/** After a press the button rests: a double tap is not two pieces. */
const REST_MS = 2000

/**
 * The gum of the meal records: what is being chewed and the day's, and
 * the two presses, 噛む (a snack recorded) and 噛み終わった (its end). The
 * day is 生活's own, which begins at the hour set for it.
 */
export function useGum() {
  const status = foodRoute.useStatus()
  // Another account's records are another engine: what was read of the one
  // before is not shown.
  const engine = status === 'open' ? foodRoute.current() : undefined
  const [read, setRead] = useState<{
    engine: SealedFood
    gums: FoodView[]
    dayStartHour: number
  }>()
  const [busy, setBusy] = useState(false)
  const [resting, setResting] = useState(false)
  const [error, setError] = useState('')
  const now = useNow('second')

  // Only the latest read is shown, and none begun before a press.
  const latest = useRef(0)
  const reload = useCallback(async () => {
    const request = ++latest.current
    if (!engine) return
    try {
      const [meals, settings] = await Promise.all([
        engine.meals(),
        sleepRoute.open().then((sleep) => sleep.settings.get()),
      ])
      if (request !== latest.current) return
      setRead({
        engine,
        gums: meals.filter((meal) => meal.gum),
        dayStartHour: settings.dayStartHour,
      })
      setError('')
    } catch (cause) {
      if (request === latest.current) setError(errorText(cause))
    }
  }, [engine])
  const readAgain = useCallback(() => void reload(), [reload])
  useEffect(() => {
    setError('')
    readAgain()
  }, [readAgain])
  useEffect(() => onFoodChanged(readAgain), [readAgain])
  // Come back to: another device may have recorded one.
  useEffect(() => {
    const shown = () => {
      if (document.visibilityState === 'visible') readAgain()
    }
    document.addEventListener('visibilitychange', shown)
    return () => document.removeEventListener('visibilitychange', shown)
  }, [readAgain])
  useEffect(() => {
    if (!resting) return
    const timer = setTimeout(() => setResting(false), REST_MS)
    return () => clearTimeout(timer)
  }, [resting])

  const shown = read?.engine === engine ? read : undefined
  const day = shown && morningOf(new Date(now), shown.dayStartHour)
  const state = shown && day ? gumState(shown.gums, day, now) : undefined

  /** Writes one record, and shows it at once in place of its old self. */
  const write = async (work: (food: SealedFood) => Promise<FoodView>) => {
    if (!engine) return
    setBusy(true)
    setError('')
    try {
      const saved = await work(engine)
      latest.current++
      setRead(
        (before) =>
          before && {
            ...before,
            gums: [
              ...before.gums.filter((gum) => gum.id !== saved.id),
              ...(before.engine === engine ? [saved] : []),
            ],
          },
      )
      foodChanged(readAgain)
      return true
    } catch (cause) {
      setError(errorText(cause, say('failed')))
    } finally {
      setBusy(false)
    }
  }

  return {
    status,
    state,
    now,
    error,
    canChew: !!state && !busy && !resting,
    canEnd: !!state?.chewing && !busy,
    chew: async () => {
      if (!shown) return
      const recordedOn = morningOf(new Date(), shown.dayStartHour)
      const done = await write((food) =>
        food.create('meals', {
          content: '',
          amount: 0,
          recordedOn,
          mealKind: 'snack',
          items: [
            {
              itemId: null,
              name: say('food-name'),
              quantity: 1,
              unit: say('food-unit'),
              price: null,
            },
          ],
          gum: {},
        }),
      )
      if (done) setResting(true)
    },
    end: async () => {
      const id = state?.chewing?.id
      if (!id) return
      await write((food) =>
        food.update('meals', id, { gum: { endedAt: Date.now() } }),
      )
    },
  }
}
