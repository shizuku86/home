import type { DatabaseSync } from 'node:sqlite'

/**
 * Makes `audience` the user's own and gives every plaintext row of the
 * given tables an active encrypted item of its kind there, as a move that
 * wrote them all would (the server checks this before recording a move;
 * see plaintext-purge.ts). The items hold nothing readable.
 */
export function storeMoved(
  db: DatabaseSync,
  user: string,
  audience: string,
  tables: { table: string; kind: number }[],
) {
  db.prepare(
    `INSERT OR IGNORE INTO audience (id, owner_id, version, write_epoch,
       readable_epochs, statement, signature, created_at, updated_at)
     VALUES (?, ?, 1, 1, '[1]', 'x', 'x', 0, 0)`,
  ).run(audience, user)
  for (const { table, kind } of tables)
    db.prepare(
      `INSERT OR REPLACE INTO sealed_item (id, owner_id, kind, audience_id,
         epoch, version, state, content_id, wrap_nonce, wrapped_data_key,
         content_nonce, ciphertext, updated_at)
       SELECT id, ?, ?, ?, 1, 1, 1, 'x', 'x', 'x', 'x', 'x', 0
       FROM ${table} WHERE user_id = ?`,
    ).run(user, kind, audience, user)
}
