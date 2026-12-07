import type { z } from '@hono/zod-openapi'

import type { sealedIndex, sealedRow } from './sealed-schemas'

/** Fails the batch (rolling it back) when the previous statement changed nothing. */
const guard = (db: D1Database) =>
  db.prepare(
    `INSERT INTO write_guard (must_change) SELECT NULL WHERE changes() = 0`,
  )

export type ItemWrite = {
  id: string
  expectedVersion: string
  item: z.infer<typeof sealedRow>
}

/**
 * Writes items of one audience and that audience's index in one batch: every
 * item and the index change from the versions the browser read, or nothing
 * changes (5.1.1).
 */
export async function writeSealed(
  db: D1Database,
  me: string,
  persona: string,
  writes: ItemWrite[],
  index: z.infer<typeof sealedIndex>,
) {
  const [first] = writes
  // Versions only go up by one, from the version the browser read; the
  // index is the one of the audience and epoch the items are written in.
  if (
    writes.length === 0 ||
    new Set(writes.map((w) => w.id)).size !== writes.length ||
    BigInt(index.version) !== BigInt(index.expectedVersion) + 1n ||
    writes.some(
      ({ expectedVersion, item }) =>
        BigInt(item.version) !== BigInt(expectedVersion) + 1n ||
        item.epoch !== index.epoch ||
        item.audienceId !== first.item.audienceId,
    )
  )
    return 'invalid' as const
  const audienceId = first.item.audienceId
  const now = Date.now()
  // The owner writes only in the audience's current write epoch (8.5).
  const writable = `EXISTS (SELECT 1 FROM audience WHERE id = ?
    AND persona_id = ? AND write_epoch = ?)`
  const placement = [audienceId, persona, Number(index.epoch)]
  const statements = writes.flatMap(({ id: itemId, expectedVersion, item }) => {
    const columns = [
      Number(item.epoch),
      Number(item.version),
      item.state,
      item.contentId,
      item.wrapNonce,
      item.wrappedDataKey,
      item.contentNonce,
      item.ciphertext,
      now,
    ]
    const statement =
      expectedVersion === '0'
        ? db
            .prepare(
              `INSERT INTO sealed_item (id, owner_id, kind, audience_id, epoch,
                version, state, content_id, wrap_nonce, wrapped_data_key,
                content_nonce, ciphertext, updated_at)
              SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${writable}`,
            )
            .bind(itemId, me, item.kind, audienceId, ...columns, ...placement)
        : db
            .prepare(
              // A tombstone stays deleted (A.6): only live items change.
              `UPDATE sealed_item SET epoch = ?, version = ?, state = ?,
                content_id = ?, wrap_nonce = ?, wrapped_data_key = ?,
                content_nonce = ?, ciphertext = ?, updated_at = ?
              WHERE id = ? AND owner_id = ? AND kind = ? AND audience_id = ?
                AND version = ? AND state = 1 AND ${writable}`,
            )
            .bind(
              ...columns,
              itemId,
              me,
              item.kind,
              audienceId,
              Number(expectedVersion),
              ...placement,
            )
    return [statement, guard(db)]
  })
  const indexColumns = [
    Number(index.version),
    index.nonce,
    index.body,
    index.signature,
    now,
  ]
  const writeIndex =
    index.expectedVersion === '0'
      ? db
          .prepare(
            `INSERT INTO owner_index (version, nonce, body, signature,
              updated_at, audience_id, epoch)
            SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${writable}`,
          )
          .bind(...indexColumns, audienceId, Number(index.epoch), ...placement)
      : db
          .prepare(
            `UPDATE owner_index SET version = ?, nonce = ?, body = ?,
              signature = ?, updated_at = ?
            WHERE audience_id = ? AND epoch = ? AND version = ?
              AND ${writable}`,
          )
          .bind(
            ...indexColumns,
            audienceId,
            Number(index.epoch),
            Number(index.expectedVersion),
            ...placement,
          )
  try {
    await db.batch([...statements, writeIndex, guard(db)])
  } catch {
    return 'conflict' as const
  }
  return 'ok' as const
}
