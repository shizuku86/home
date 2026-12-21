/**
 * Ends `followerId`'s follow of `followeeId` (asked or accepted), whichever
 * of the two ends it, and takes back what the follower was given in the
 * followee's audiences. The owner's browser drops them from its signed
 * statement on its next sync.
 */
export function endFollow(
  db: D1Database,
  followerId: string,
  followeeId: string,
) {
  return db.batch([
    db
      .prepare(`DELETE FROM follow WHERE follower_id = ? AND followee_id = ?`)
      .bind(followerId, followeeId),
    db
      .prepare(
        `DELETE FROM audience_member WHERE member_id = ? AND audience_id IN
        (SELECT id FROM audience WHERE persona_id = ?)`,
      )
      .bind(followerId, followeeId),
  ])
}
