import type { ProfileRow } from './icon-url'

/**
 * Points the profile at `next` (or at no icon), from the icon it had: the
 * key, type and version change together, and only if no other upload
 * changed them meanwhile. Returns the key replaced, to be removed.
 */
export async function switchIcon(
  db: D1Database,
  owner: { user: string; persona: string },
  next: { key: string; type: string } | null,
) {
  for (;;) {
    const current = await db
      // Still the user's: a persona deleted meanwhile, and its ID taken
      // again by another user, is not theirs to change.
      .prepare(`SELECT icon_key FROM persona WHERE id = ? AND user_id = ?`)
      .bind(owner.persona, owner.user)
      .first<{ icon_key: string | null }>()
    if (!current) throw new Error('The persona is missing')
    const previous = current.icon_key
    const row = await db
      .prepare(
        `UPDATE persona SET icon_key = ?, icon_type = ?,
          icon_version = icon_version + 1, updated_at = ?
        WHERE id = ? AND user_id = ? AND icon_key IS ?
        RETURNING icon_type, icon_version`,
      )
      .bind(
        next?.key ?? null,
        next?.type ?? null,
        Date.now(),
        owner.persona,
        owner.user,
        previous,
      )
      .first<ProfileRow>()
    if (row) return { previous, row }
  }
}
