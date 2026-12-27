/** Questions a day: each user's, and everyone's together (the cost's cap). */
export const dailyLimits = { user: 20, everyone: 100 } as const

/** The day in Japan (UTC+9, no summer time), as `2026-12-27`. */
export const dayInJapan = (now: number) =>
  new Date(now + 9 * 3_600_000).toISOString().slice(0, 10)

/** How many more questions the user may ask that day. */
export async function questionsLeft(
  db: D1Database,
  userId: string,
  day: string,
) {
  const row = await db
    .prepare(
      `SELECT COALESCE(SUM(count), 0) AS everyone,
        COALESCE(SUM(CASE WHEN user_id = ? THEN count END), 0) AS mine
      FROM consult_usage WHERE day = ?`,
    )
    .bind(userId, day)
    .first<{ everyone: number; mine: number }>()
  return Math.max(
    0,
    Math.min(
      dailyLimits.user - (row?.mine ?? 0),
      dailyLimits.everyone - (row?.everyone ?? 0),
    ),
  )
}

/**
 * Counts one question before it is sent, in one statement, so questions
 * sent at once cannot pass a limit together. False when at a limit.
 */
export async function countQuestion(
  db: D1Database,
  userId: string,
  day: string,
) {
  const row = await db
    .prepare(
      `INSERT INTO consult_usage (user_id, day, count)
      SELECT ?, ?, 1 WHERE (
        SELECT COALESCE(SUM(count), 0) FROM consult_usage WHERE day = ?
      ) < ?
      ON CONFLICT (day, user_id) DO UPDATE SET count = count + 1
        WHERE count < ?
      RETURNING count`,
    )
    .bind(userId, day, day, dailyLimits.everyone, dailyLimits.user)
    .first<{ count: number }>()
  return row !== null
}

/** Takes a question back: the AI service never took it. */
export async function uncountQuestion(
  db: D1Database,
  userId: string,
  day: string,
) {
  await db
    .prepare(
      `UPDATE consult_usage SET count = count - 1
      WHERE user_id = ? AND day = ? AND count > 0`,
    )
    .bind(userId, day)
    .run()
}
