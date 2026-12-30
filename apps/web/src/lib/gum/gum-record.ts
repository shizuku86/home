import type { Fields } from '../food/food-fields'
import type { GumPiece, GumTime, StoredFood } from '../food/food-types'
import { MOST_PIECES, piecesOf } from './gum'

// The records gum is kept in: the pieces of a day chewed with nothing else
// eaten between them are one snack, 「ガム 3個」, with when each was chewed.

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
 * Whether anything else of the day, a meal or a snack, was recorded after
 * `since`. When it was eaten is not kept, so when it was recorded stands
 * for it.
 */
const eatenSince = (records: StoredFood[], day: string, since: number) =>
  records.some(
    (record) =>
      !record.gum && record.recordedOn === day && record.createdAt > since,
  )

/**
 * The fields of `record` with one more piece begun at `at`; undefined when
 * something else of `records` was eaten between, on another day, or when
 * the record was made into more than gum alone (a price, nutrients,
 * another food): then the piece is a snack of its own.
 */
export function withPiece(
  record: StoredFood,
  records: StoredFood[],
  recordedOn: string,
  at: number,
): Pick<Fields, 'items' | 'gum'> | undefined {
  const last = lastOf(record)
  if (!record.gum || !last || record.items?.length !== 1) return undefined
  const [item] = record.items
  const pieces = piecesOf(record.gum, record.createdAt)
  if (
    record.recordedOn !== recordedOn ||
    record.mealKind !== 'snack' ||
    record.amount !== 0 ||
    item.price !== null ||
    item.nutrients ||
    pieces.length >= MOST_PIECES ||
    eatenSince(records, recordedOn, last.startedAt)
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
