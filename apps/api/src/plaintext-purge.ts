// Once a user's records moved to encrypted storage (docs/e2ee-design.md),
// their plaintext rows are deleted: the operator keeps nothing readable.
// Each statement deletes only while the move is recorded for that user and
// audience, so it is safe in the same batch as recording the move (which
// may not happen when the records changed meanwhile).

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
