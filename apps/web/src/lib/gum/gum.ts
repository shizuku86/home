import { lapClock } from '../clock/lap-clock'
import type { FoodView } from '../food/food-types'

// ガム (docs/meals-api.md): a piece of gum is a snack among the meals, marked
// `gum`. It is chewed from when it was recorded until 噛み終わった, the next
// piece, or an hour, whichever comes first; so the time runs on with the
// page closed, and on another device.

const MINUTE = 60_000

/** The most that is measured. */
const GUM_MOST_MINUTES = 59
/** The time stops being counted here. */
const GUM_ENDS_MS = (GUM_MOST_MINUTES + 1) * MINUTE

export type GumMeal = Pick<
  FoodView,
  'id' | 'gum' | 'items' | 'recordedOn' | 'createdAt'
>

export interface ChewedGum {
  id: string
  /** When it was begun, in ms. */
  since: number
  /** How many pieces (1, unless the record was edited). */
  pieces: number
  /** How long it was chewed; none while it is, or when never said. */
  minutes?: number
}

export interface GumState {
  /** The piece being chewed, if any. */
  chewing?: ChewedGum
  /** Those of the day, the first one first. */
  today: ChewedGum[]
  /** Pieces of the day. */
  count: number
}

/** What the gum among `meals` comes to at `now`, on `day`. */
export function gumState(meals: GumMeal[], day: string, now: number): GumState {
  const gums = meals
    .filter((meal) => meal.gum)
    .map((meal) => ({ meal, since: Date.parse(meal.createdAt) }))
    .sort((a, b) => a.since - b.since)
  let chewing: ChewedGum | undefined
  const today: ChewedGum[] = []
  gums.forEach(({ meal, since }, index) => {
    const next = gums.at(index + 1)?.since
    const until = Math.min(meal.gum?.endedAt ?? Infinity, next ?? Infinity)
    const ended = until - since < GUM_ENDS_MS
    const chewed: ChewedGum = {
      id: meal.id,
      since,
      pieces: meal.items?.[0]?.quantity ?? 1,
      ...(ended ? { minutes: wholeMinutes(until - since) } : {}),
    }
    if (!ended && now - since < GUM_ENDS_MS) chewing = chewed
    if (meal.recordedOn === day) today.push(chewed)
  })
  return {
    ...(chewing ? { chewing } : {}),
    today,
    count: today.reduce((sum, gum) => sum + gum.pieces, 0),
  }
}

/** Below a minute is said as 1; another device's clock may be ahead. */
const wholeMinutes = (ms: number) => Math.max(1, Math.floor(ms / MINUTE))

/** The time since `since`, no further than 59:59. */
export const gumClock = (since: number, now: number) =>
  lapClock(Math.min(now - since, GUM_ENDS_MS - 1))
