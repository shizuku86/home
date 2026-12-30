import { lapClock } from '../clock/lap-clock'
import type { FoodView, GumPiece, GumTime } from '../food/food-types'

// ガム (docs/meals-api.md): gum is a snack among the meals, marked `gum`;
// pieces chewed one after another are one snack (gum-record.ts). A piece is
// chewed from when it was begun until 噛み終わった, the next piece, or an
// hour, whichever comes first; so the time runs on with the page closed,
// and on another device.

const MINUTE = 60_000

/** The most that is measured. */
const GUM_MOST_MINUTES = 59
/** The time stops being counted here. */
export const GUM_ENDS_MS = (GUM_MOST_MINUTES + 1) * MINUTE

/** The most pieces of one snack. */
export const MOST_PIECES = 100

export type GumMeal = Pick<
  FoodView,
  'id' | 'gum' | 'items' | 'recordedOn' | 'createdAt'
>

/** The pieces of a record, the first one first. */
export const piecesOf = (gum: GumTime, createdAt: number): GumPiece[] =>
  gum.pieces ?? [
    {
      startedAt: createdAt,
      ...(gum.endedAt === undefined ? {} : { endedAt: gum.endedAt }),
    },
  ]

/** One piece. */
export interface ChewedGum {
  /** The record it is of. */
  id: string
  /** When it was begun, in ms. */
  since: number
  /** How long it was chewed; none while it is, or when never said. */
  minutes?: number
}

export interface GumState {
  /** The piece being chewed, if any. */
  chewing?: ChewedGum
  /** Those of the day, the first one first. */
  today: ChewedGum[]
  /** Pieces of the day, as many as its records say (they can be edited). */
  count: number
}

/** Every piece of `meals`, the first one first, and the one being chewed. */
function chewedOf(meals: GumMeal[], now: number) {
  const pieces = meals
    .flatMap((meal) =>
      meal.gum
        ? piecesOf(meal.gum, Date.parse(meal.createdAt)).map((piece) => ({
            meal,
            ...piece,
          }))
        : [],
    )
    .sort((a, b) => a.startedAt - b.startedAt)
  let chewing: ChewedGum | undefined
  const chewed = pieces.map(({ meal, startedAt: since, endedAt }, index) => {
    const next = pieces.at(index + 1)?.startedAt
    const until = Math.min(endedAt ?? Infinity, next ?? Infinity)
    const ended = until - since < GUM_ENDS_MS
    const piece: ChewedGum = {
      id: meal.id,
      since,
      ...(ended ? { minutes: wholeMinutes(until - since) } : {}),
    }
    if (!ended && now - since < GUM_ENDS_MS) chewing = piece
    return { meal, piece, ...(ended ? { until } : {}) }
  })
  return { chewed, chewing }
}

/** What the gum among `meals` comes to at `now`, on `day`. */
export function gumState(meals: GumMeal[], day: string, now: number): GumState {
  const { chewed, chewing } = chewedOf(meals, now)
  return {
    ...(chewing ? { chewing } : {}),
    today: chewed
      .filter(({ meal }) => meal.recordedOn === day)
      .map(({ piece }) => piece),
    count: meals
      .filter((meal) => meal.gum && meal.recordedOn === day)
      .reduce((sum, meal) => sum + (meal.items?.[0]?.quantity ?? 1), 0),
  }
}

/** When the gum of one record was chewed, from its first piece to its last. */
export interface GumSpan {
  since: number
  /** When the last was ended; none while it is chewed, or never said. */
  until?: number
  /** Added up over the pieces, without the time between them. */
  minutes?: number
  chewing: boolean
}

/** That of `meal`, among the others (the next one ends the one before). */
export function gumSpan(
  meal: GumMeal,
  meals: GumMeal[],
  now: number,
): GumSpan | undefined {
  const { chewed, chewing } = chewedOf(meals, now)
  const own = chewed.filter((one) => one.meal.id === meal.id)
  const last = own.at(-1)
  if (!last) return undefined
  const known = own.every(({ until }) => until !== undefined)
  const chewedMs = own.reduce(
    // Ended on a device whose clock is behind, it is none, not less.
    (sum, { piece, until }) => sum + Math.max(0, (until ?? 0) - piece.since),
    0,
  )
  return {
    since: own[0].piece.since,
    ...(last.until === undefined ? {} : { until: last.until }),
    ...(known ? { minutes: wholeMinutes(chewedMs) } : {}),
    chewing: chewing === last.piece,
  }
}

/** Below a minute is said as 1; another device's clock may be ahead. */
const wholeMinutes = (ms: number) => Math.max(1, Math.floor(ms / MINUTE))

/** The time since `since`, no further than 59:59. */
export const gumClock = (since: number, now: number) =>
  lapClock(Math.min(now - since, GUM_ENDS_MS - 1))
