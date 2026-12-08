/**
 * Takes back what `followerId` was given in `followeeId`'s audiences. The
 * owner's browser drops them from its signed statement on its next sync.
 */
export function revokeGrants(
  db: D1Database,
  followerId: string,
  followeeId: string,
) {
  return db
    .prepare(
      `DELETE FROM audience_member WHERE member_id = ? AND audience_id IN
      (SELECT id FROM audience WHERE persona_id = ?)`,
    )
    .bind(followerId, followeeId)
}
