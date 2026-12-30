import type { Fields } from '../food/food-fields'
import type { GumPiece, GumTime, StoredFood } from '../food/food-types'
import { GUM_ENDS_MS, MOST_PIECES, piecesOf } from './gum'

// The records gum is kept in: pieces chewed one after another are one
// snack, 「ガム 3個」, with when each was chewed.

/** A piece begun within this of the end of the last one goes on with it. */
export const GUM_GAP_MS = 30 * 60_000

/** What a piece of gum is called among the meals. */
export interface GumFood {
  name: string
  unit: string
}

/** The snack a first piece makes. */
export const firstGum = (
  food: GumFood,
  recordedOn: string,
  at: number,
): Fields => ({
  content: '',
  amount: 0,
  recordedOn,
  mealKind: 'snack',
  items: [{ itemId: null, ...food, quantity: 1, price: null }],
  gum: { pieces: [{ startedAt: at }] },
})

const lastOf = (record: StoredFood): GumPiece | undefined =>
  record.gum && piecesOf(record.gum, record.createdAt).at(-1)

/** Of `records`, the one with the piece begun last. */
export function latestGum<T extends { value: StoredFood }>(
  records: T[],
): T | undefined {
  let latest: { record: T; at: number } | undefined
  for (const record of records) {
    const at = lastOf(record.value)?.startedAt
    if (at !== undefined && !(latest && latest.at >= at))
      latest = { record, at }
  }
  return latest?.record
}

/**
 * The fields of `record` with one more piece begun at `at`; undefined when
 * that is not one after the other, or when the record was made into more
 * than gum alone (a price, nutrients, another food): then it stands by
 * itself, and the piece is a snack of its own.
 */
export function withPiece(
  record: StoredFood,
  recordedOn: string,
  at: number,
): Pick<Fields, 'items' | 'gum'> | undefined {
  const last = lastOf(record)
  if (!record.gum || !last || record.items?.length !== 1) return undefined
  const [item] = record.items
  // Still chewed, it ends now; after an hour nobody knows when it did.
  const end = last.endedAt ?? (at - last.startedAt < GUM_ENDS_MS ? at : 0)
  const pieces = piecesOf(record.gum, record.createdAt)
  if (
    record.recordedOn !== recordedOn ||
    record.mealKind !== 'snack' ||
    record.amount !== 0 ||
    item.price !== null ||
    item.nutrients ||
    pieces.length >= MOST_PIECES ||
    at - end > GUM_GAP_MS
  )
    return undefined
  return {
    items: [{ ...item, quantity: item.quantity + 1 }],
    gum: { pieces: [...pieces, { startedAt: at }] },
  }
}

/**
 * The gum of `record` with the piece begun at `startedAt` ended at `at`;
 * undefined when it was ended, or another device began one after it.
 */
export function endedGum(
  record: StoredFood,
  startedAt: number,
  at: number,
): GumTime | undefined {
  if (!record.gum) return undefined
  const pieces = piecesOf(record.gum, record.createdAt)
  const last = pieces.at(-1)
  if (last?.startedAt !== startedAt || last.endedAt !== undefined)
    return undefined
  return { pieces: [...pieces.slice(0, -1), { ...last, endedAt: at }] }
}

/**
 * The gum of a record edited to `items`: made fewer (one was pressed by
 * mistake), the last pieces go; undefined when nothing does.
 */
export function gumAfterEdit(
  gum: GumTime | undefined,
  items: Fields['items'],
): GumTime | undefined {
  const quantity = items?.[0]?.quantity
  if (!gum?.pieces || quantity === undefined) return undefined
  const left = Math.max(1, Math.ceil(quantity))
  return left < gum.pieces.length
    ? { pieces: gum.pieces.slice(0, left) }
    : undefined
}
