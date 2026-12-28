import { currentKey } from '../keys/current-key'
import { fromBase64Url, toBase64Url } from './base64url'
import type { InboxKind } from './inbox-kinds'
import { sealTo } from './seal-to'

/** Foods and meals waiting for the user's devices, at most. */
export const INBOX_LIMIT = 200

/**
 * Seals what an assistant sent to the user's receiving key and keeps only
 * that (docs/food-inbox.md); not when the user has no keys, or the inbox
 * is full.
 */
export async function putIn(
  db: D1Database,
  userId: string,
  item: { kind: InboxKind; at: number; body: Record<string, unknown> },
): Promise<'put' | 'no-keys' | 'full'> {
  const key = await currentKey(db, userId)
  if (!key) return 'no-keys'
  const { kind, at } = item
  const sealed = await sealTo(
    new TextEncoder().encode(JSON.stringify({ type: kind, ...item.body, at })),
    fromBase64Url(key.receiving_public),
  )
  // The count and the insert in one statement: two at once never pass
  // the limit together.
  const result = await db
    .prepare(
      `INSERT INTO inbox_item (id, user_id, kind, key_version, sealed, created_at)
      SELECT ?, ?, ?, ?, ?, ?
      WHERE (SELECT COUNT(*) FROM inbox_item WHERE user_id = ?) < ?`,
    )
    .bind(
      crypto.randomUUID(),
      userId,
      kind,
      key.key_version,
      toBase64Url(sealed),
      at,
      userId,
      INBOX_LIMIT,
    )
    .run()
  return result.meta.changes ? 'put' : 'full'
}
