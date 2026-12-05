// Once a user's records moved to encrypted storage (docs/e2ee-design.md),
// their plaintext rows are deleted: the operator keeps nothing readable.
// Each statement deletes only while the move is recorded for that user and
// audience, so it is safe in the same batch as recording the move (which
// may not happen when the records changed meanwhile).

/**
 * The condition, for the statement recording a move (`?1` the user, `?2`
 * the audience), that the records really are in encrypted storage: the
 * audience is the user's own, and every plaintext row of `table` has an
 * active encrypted item of `kind` with its ID in that audience. A move
 * recorded otherwise (a broken page, a request made by hand) would delete
 * records that were never encrypted.
 */
export function movedInto(
  table:
    'book' | 'sleep_record' | 'meal_record' | 'cooking_record' | 'tracked_item',
  kind: number,
) {
  return `EXISTS (SELECT 1 FROM audience WHERE id = ?2 AND owner_id = ?1)
    AND NOT EXISTS (SELECT 1 FROM ${table} AS plain
      WHERE plain.user_id = ?1 AND NOT EXISTS (
        SELECT 1 FROM sealed_item AS item
        WHERE item.id = plain.id AND item.owner_id = ?1
          AND item.audience_id = ?2 AND item.kind = ${kind}
          AND item.state = 1))`
}

/** Deletes the plaintext library of a user whose books moved. */
export function purgePlainLibrary(
  db: D1Database,
  userId: string,
  audienceId: string,
) {
  const moved = `EXISTS (SELECT 1 FROM library_sealed
    WHERE user_id = ?1 AND audience_id = ?2)`
  const books = `SELECT id FROM book WHERE user_id = ?1`
  return [
    `DELETE FROM book_tag_assignment WHERE book_id IN (${books}) AND ${moved}`,
    `DELETE FROM book_author WHERE book_id IN (${books}) AND ${moved}`,
    `DELETE FROM book_copy WHERE book_id IN (${books}) AND ${moved}`,
    `DELETE FROM book WHERE user_id = ?1 AND ${moved}`,
    `DELETE FROM book_series WHERE user_id = ?1 AND ${moved}`,
    `DELETE FROM book_tag WHERE user_id = ?1 AND ${moved}`,
    `DELETE FROM library_location WHERE user_id = ?1 AND ${moved}`,
  ].map((sql) => db.prepare(sql).bind(userId, audienceId))
}

/** Deletes the plaintext sleep records of a user whose records moved. */
export function purgePlainSleep(
  db: D1Database,
  userId: string,
  audienceId: string,
) {
  return [
    db
      .prepare(
        `DELETE FROM sleep_record WHERE user_id = ?1 AND EXISTS (
          SELECT 1 FROM sleep_sealed WHERE user_id = ?1 AND audience_id = ?2)`,
      )
      .bind(userId, audienceId),
  ]
}
