import type { UserKeyRow } from './key-rows'

/** The user's key in use (not replaced), if any. */
export async function currentKey(db: D1Database, userId: string) {
  return db
    .prepare(
      `SELECT key_version, signing_public, receiving_public,
        certificate_created_at, signature
      FROM user_key WHERE user_id = ? AND replaced_at IS NULL
      ORDER BY key_version DESC LIMIT 1`,
    )
    .bind(userId)
    .first<UserKeyRow>()
}
