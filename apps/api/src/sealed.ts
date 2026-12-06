import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import type { Context } from 'hono'

import { createAuth } from './auth'
import type { AuthBindings } from './auth'
import { currentKey } from './keys'
import { actingPersona } from './personas'

// Audiences and encrypted items (docs/e2ee-design.md 4.4, 4.5, 5.1, 8.5).
//
// Browsers create, sign and encrypt everything; this API stores it and
// enforces access control as defence in depth: only the owner writes, and
// items and indexes go only to the owner and to members holding a key of
// that epoch. Writes name the version they replace, and an item changes
// only together with its audience's index (one batch, see write_guard).

const b64 = (bytes: number) =>
  z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/)
    .refine(
      (v) => v.length % 4 !== 1 && Math.floor((v.length * 3) / 4) === bytes,
    )
const b64Max = (chars: number) =>
  z
    .string()
    .max(chars)
    .regex(/^[A-Za-z0-9_-]*$/)
    .refine((v) => v.length % 4 !== 1)
// Versions and epochs are stored as D1 integers and read back as JavaScript
// numbers: keep them exact.
export const decimal = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,15})$/)
  .refine((v) => Number(v) <= Number.MAX_SAFE_INTEGER)
const id = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
// D1 stores at most about 2 MB per value.
const MAX_CIPHERTEXT = 1_000_000
const MAX_INDEX = 1_900_000
/** The most items one request writes: D1 runs each as two statements. */
export const MAX_BATCH = 20

const json = <T extends z.ZodType>(schema: T, description: string) => ({
  content: { 'application/json': { schema } },
  description,
})
const body = <T extends z.ZodType>(schema: T) => ({
  body: { required: true, content: { 'application/json': { schema } } },
})
const error = z.object({ error: z.string() })
const errors = {
  400: json(error, 'Invalid request'),
  401: json(error, 'Unauthorized'),
  403: json(error, 'Not the owner, or not a member'),
  404: json(error, 'Not found'),
  409: json(error, 'The stored version changed; read it again'),
}
const ok = json(z.object({ ok: z.literal(true) }), 'Done')

const statementFields = {
  version: decimal,
  writeEpoch: decimal,
  readableEpochs: z.array(decimal).min(1).max(2),
  statement: b64Max(16_384),
  signature: b64(64),
}
const sealedIndex = z
  .object({
    epoch: decimal,
    expectedVersion: decimal,
    version: decimal,
    nonce: b64(24),
    body: b64Max(MAX_INDEX),
    signature: b64(64),
  })
  .strict()
const sealedRow = z
  .object({
    kind: z.number().int().min(1).max(8),
    audienceId: id,
    epoch: decimal,
    version: decimal,
    state: z.union([z.literal(1), z.literal(2)]),
    contentId: b64(16),
    wrapNonce: b64(24),
    wrappedDataKey: b64(48),
    contentNonce: b64(24),
    ciphertext: b64Max(MAX_CIPHERTEXT),
  })
  .strict()

type Env = {
  Bindings: AuthBindings
  /** The signed-in user, and the persona the request acts as. */
  Variables: { sealedUserId: string; sealedPersonaId: string }
}

function app() {
  const created = new OpenAPIHono<Env>({
    defaultHook: (result, c) => {
      if (!result.success) return c.json({ error: 'Invalid request' }, 400)
    },
  })
  created.use('*', async (c, next) => {
    const session = await createAuth(c.env).api.getSession({
      headers: c.req.raw.headers,
    })
    if (!session) return c.json({ error: 'Unauthorized' }, 401)
    // As in keys.ts: a write names the user it was prepared for.
    if (c.req.method !== 'GET') {
      const expected = c.req.header('X-Expected-User')
      if (!expected) return c.json({ error: 'Invalid request' }, 400)
      if (expected !== session.user.id)
        return c.json({ error: 'The signed-in user changed' }, 409)
    }
    c.set('sealedUserId', session.user.id)
    // Audiences belong to personas (docs/accounts-design.md 7.2).
    const persona = await actingPersona(
      c.env.DB,
      session.user.id,
      c.req.header('X-Persona'),
    )
    if (!persona) return c.json({ error: 'Not your persona' }, 403)
    c.set('sealedPersonaId', persona)
    c.header('Cache-Control', 'no-store')
    return next()
  })
  return created
}

export const audiencesApp = app()
export const sealedItemsApp = app()

const epochsOf = (text: string) => text.split(',').map(Number)
const validEpochs = (write: string, readable: string[]) =>
  readable.includes(write) && new Set(readable).size === readable.length

type AudienceRow = {
  id: string
  owner_id: string
  owner_name: string
  version: number
  write_epoch: number
  readable_epochs: string
  statement: string
  signature: string
}

audiencesApp.openapi(
  createRoute({
    method: 'get',
    path: '/',
    responses: {
      200: json(
        z.object({
          audiences: z.array(
            z.object({
              id: z.string(),
              ownerId: z.string(),
              ownerName: z.string(),
              version: z.string(),
              writeEpoch: z.string(),
              readableEpochs: z.array(z.string()),
              statement: z.string(),
              signature: z.string(),
              /** The signed-in member's sealed keys (empty for the owner). */
              grants: z.array(
                z.object({
                  epoch: z.string(),
                  wrappedKey: z.string(),
                  signature: z.string(),
                }),
              ),
              /** Who holds a key of which epoch (the owner only). */
              members: z.array(
                z.object({ memberId: z.string(), epoch: z.string() }),
              ),
            }),
          ),
        }),
        'The audiences the signed-in user owns or is a member of',
      ),
      ...errors,
    },
  }),
  async (c) => {
    const me = c.get('sealedPersonaId')
    const [audiences, grants, members] = await c.env.DB.batch<
      Record<string, unknown>
    >([
      c.env.DB.prepare(
        `SELECT a.id, a.persona_id AS owner_id, u.name AS owner_name,
          a.version, a.write_epoch, a.readable_epochs, a.statement, a.signature
        FROM audience a JOIN persona u ON u.id = a.persona_id
        WHERE a.persona_id = ?1 OR a.id IN
          (SELECT audience_id FROM audience_member WHERE member_id = ?1)
        ORDER BY a.created_at`,
      ).bind(me),
      c.env.DB.prepare(
        `SELECT audience_id, epoch, wrapped_key, signature
        FROM audience_member WHERE member_id = ?`,
      ).bind(me),
      c.env.DB.prepare(
        `SELECT m.audience_id, m.member_id, m.epoch FROM audience_member m
        JOIN audience a ON a.id = m.audience_id WHERE a.persona_id = ?`,
      ).bind(me),
    ])
    const grantRows = grants.results as {
      audience_id: string
      epoch: number
      wrapped_key: string
      signature: string
    }[]
    const memberRows = members.results as {
      audience_id: string
      member_id: string
      epoch: number
    }[]
    return c.json(
      {
        audiences: (audiences.results as AudienceRow[]).map((row) => ({
          id: row.id,
          ownerId: row.owner_id,
          ownerName: row.owner_name,
          version: String(row.version),
          writeEpoch: String(row.write_epoch),
          readableEpochs: row.readable_epochs.split(','),
          statement: row.statement,
          signature: row.signature,
          grants: grantRows
            .filter((grant) => grant.audience_id === row.id)
            .map((grant) => ({
              epoch: String(grant.epoch),
              wrappedKey: grant.wrapped_key,
              signature: grant.signature,
            })),
          members:
            row.owner_id === me
              ? memberRows
                  .filter((member) => member.audience_id === row.id)
                  .map((member) => ({
                    memberId: member.member_id,
                    epoch: String(member.epoch),
                  }))
              : [],
        })),
      },
      200,
    )
  },
)

audiencesApp.openapi(
  createRoute({
    method: 'post',
    path: '/',
    request: body(z.object({ id, ...statementFields }).strict()),
    responses: { 201: ok, ...errors },
  }),
  async (c) => {
    const me = c.get('sealedPersonaId')
    const input = c.req.valid('json')
    if (
      input.version !== '1' ||
      !validEpochs(input.writeEpoch, input.readableEpochs)
    )
      return c.json({ error: 'Invalid request' }, 400)
    if (!(await currentKey(c.env.DB, me)))
      return c.json({ error: 'Set up your keys first' }, 409)
    const now = Date.now()
    try {
      await c.env.DB.prepare(
        `INSERT INTO audience (id, owner_id, persona_id, version,
          write_epoch, readable_epochs, statement, signature, created_at,
          updated_at)
        VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          input.id,
          c.get('sealedUserId'),
          me,
          Number(input.writeEpoch),
          input.readableEpochs.join(','),
          input.statement,
          input.signature,
          now,
          now,
        )
        .run()
    } catch {
      return c.json({ error: 'The audience already exists' }, 409)
    }
    return c.json({ ok: true as const }, 201)
  },
)

audiencesApp.openapi(
  createRoute({
    method: 'put',
    path: '/{id}',
    request: {
      params: z.object({ id }),
      ...body(
        z.object({ expectedVersion: decimal, ...statementFields }).strict(),
      ),
    },
    responses: { 200: ok, ...errors },
  }),
  async (c) => {
    const me = c.get('sealedPersonaId')
    const input = c.req.valid('json')
    if (
      BigInt(input.version) !== BigInt(input.expectedVersion) + 1n ||
      !validEpochs(input.writeEpoch, input.readableEpochs)
    )
      return c.json({ error: 'Invalid request' }, 400)
    const result = await c.env.DB.prepare(
      `UPDATE audience SET version = ?, write_epoch = ?, readable_epochs = ?,
        statement = ?, signature = ?, updated_at = ?
      WHERE id = ? AND persona_id = ? AND version = ?`,
    )
      .bind(
        Number(input.version),
        Number(input.writeEpoch),
        input.readableEpochs.join(','),
        input.statement,
        input.signature,
        Date.now(),
        c.req.valid('param').id,
        me,
        Number(input.expectedVersion),
      )
      .run()
    if (result.meta.changes !== 1)
      return c.json({ error: 'The audience changed; read it again' }, 409)
    return c.json({ ok: true as const }, 200)
  },
)

audiencesApp.openapi(
  createRoute({
    method: 'put',
    path: '/{id}/grants/{epoch}/{memberId}',
    request: {
      params: z.object({ id, epoch: decimal, memberId: z.string().min(1) }),
      ...body(
        z.object({ wrappedKey: b64Max(512), signature: b64(64) }).strict(),
      ),
    },
    responses: { 200: ok, ...errors },
  }),
  async (c) => {
    const me = c.get('sealedPersonaId')
    const params = c.req.valid('param')
    const input = c.req.valid('json')
    if (params.memberId === me)
      return c.json({ error: 'The owner needs no grant' }, 400)
    const audience = await c.env.DB.prepare(
      `SELECT readable_epochs FROM audience WHERE id = ? AND persona_id = ?`,
    )
      .bind(params.id, me)
      .first<{ readable_epochs: string }>()
    if (!audience) return c.json({ error: 'Not the owner' }, 403)
    if (!epochsOf(audience.readable_epochs).includes(Number(params.epoch)))
      return c.json({ error: 'The epoch is not readable' }, 409)
    // Only to someone who follows the owner, accepted (follows.ts, 4.9).
    // Checked in the same statement that writes, so a follow ending at the
    // same moment (which deletes the grants) cannot leave one behind.
    let written
    try {
      written = await c.env.DB.prepare(
        `INSERT INTO audience_member (audience_id, epoch, member_id,
          wrapped_key, signature, created_at)
        SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM follow
          WHERE follower_id = ? AND followee_id = ? AND status = 2)
        ON CONFLICT (audience_id, epoch, member_id) DO UPDATE SET
          wrapped_key = excluded.wrapped_key, signature = excluded.signature`,
      )
        .bind(
          params.id,
          Number(params.epoch),
          params.memberId,
          input.wrappedKey,
          input.signature,
          Date.now(),
          params.memberId,
          me,
        )
        .run()
    } catch {
      // No such user.
      return c.json({ error: 'Not found' }, 404)
    }
    if (written.meta.changes !== 1)
      return c.json({ error: 'Not an accepted follower' }, 403)
    return c.json({ ok: true as const }, 200)
  },
)

type ItemRow = {
  id: string
  owner_id: string
  kind: number
  audience_id: string
  epoch: number
  version: number
  state: number
  content_id: string
  wrap_nonce: string
  wrapped_data_key: string
  content_nonce: string
  ciphertext: string
}
type IndexRow = {
  epoch: number
  version: number
  nonce: string
  body: string
  signature: string
}

audiencesApp.openapi(
  createRoute({
    method: 'get',
    path: '/{id}/content',
    request: {
      params: z.object({ id }),
      query: z.object({
        /**
         * Only these items (comma-separated), with every index: what a
         * write needs, without the whole audience.
         */
        only: z
          .string()
          .optional()
          .transform((v) => (v === undefined ? undefined : v.split(',')))
          .pipe(z.array(id).min(1).max(MAX_BATCH).optional()),
      }),
    },
    responses: {
      200: json(
        z.object({
          indexes: z.array(
            z.object({
              epoch: z.string(),
              version: z.string(),
              nonce: z.string(),
              body: z.string(),
              signature: z.string(),
            }),
          ),
          items: z.array(
            z.object({
              id: z.string(),
              ownerId: z.string(),
              kind: z.number(),
              audienceId: z.string(),
              epoch: z.string(),
              version: z.string(),
              state: z.number(),
              contentId: z.string(),
              wrapNonce: z.string(),
              wrappedDataKey: z.string(),
              contentNonce: z.string(),
              ciphertext: z.string(),
            }),
          ),
        }),
        'The indexes and items of the epochs the signed-in user may read',
      ),
      ...errors,
    },
  }),
  async (c) => {
    const me = c.get('sealedPersonaId')
    const audienceId = c.req.valid('param').id
    const { only } = c.req.valid('query')
    const audience = await c.env.DB.prepare(
      `SELECT persona_id AS owner_id, readable_epochs FROM audience
      WHERE id = ?`,
    )
      .bind(audienceId)
      .first<{ owner_id: string; readable_epochs: string }>()
    if (!audience) return c.json({ error: 'Not found' }, 404)
    let epochs = epochsOf(audience.readable_epochs)
    if (audience.owner_id !== me) {
      const held = await c.env.DB.prepare(
        `SELECT epoch FROM audience_member WHERE audience_id = ? AND member_id = ?`,
      )
        .bind(audienceId, me)
        .all<{ epoch: number }>()
      const mine = new Set(held.results.map((row) => row.epoch))
      epochs = epochs.filter((epoch) => mine.has(epoch))
      if (epochs.length === 0) return c.json({ error: 'Not a member' }, 403)
    }
    const marks = epochs.map(() => '?').join(', ')
    const [indexes, items] = await c.env.DB.batch<Record<string, unknown>>([
      c.env.DB.prepare(
        `SELECT epoch, version, nonce, body, signature FROM owner_index
        WHERE audience_id = ? AND epoch IN (${marks})`,
      ).bind(audienceId, ...epochs),
      c.env.DB.prepare(
        `SELECT id, owner_id, kind, audience_id, epoch, version, state,
          content_id, wrap_nonce, wrapped_data_key, content_nonce, ciphertext
        FROM sealed_item WHERE audience_id = ? AND epoch IN (${marks})
          AND (? IS NULL OR id IN (SELECT value FROM json_each(?)))`,
      ).bind(
        audienceId,
        ...epochs,
        only ? 1 : null,
        JSON.stringify(only ?? []),
      ),
    ])
    return c.json(
      {
        indexes: (indexes.results as IndexRow[]).map((row) => ({
          epoch: String(row.epoch),
          version: String(row.version),
          nonce: row.nonce,
          body: row.body,
          signature: row.signature,
        })),
        items: (items.results as ItemRow[]).map((row) => ({
          id: row.id,
          // The audience's persona: the row's owner is the user, whom
          // other users must not learn (docs/accounts-design.md 3.3).
          ownerId: audience.owner_id,
          kind: row.kind,
          audienceId: row.audience_id,
          epoch: String(row.epoch),
          version: String(row.version),
          state: row.state,
          contentId: row.content_id,
          wrapNonce: row.wrap_nonce,
          wrappedDataKey: row.wrapped_data_key,
          contentNonce: row.content_nonce,
          ciphertext: row.ciphertext,
        })),
      },
      200,
    )
  },
)

/** Fails the batch (rolling it back) when the previous statement changed nothing. */
const guard = (db: D1Database) =>
  db.prepare(
    `INSERT INTO write_guard (must_change) SELECT NULL WHERE changes() = 0`,
  )

type ItemWrite = {
  id: string
  expectedVersion: string
  item: z.infer<typeof sealedRow>
}

/**
 * Writes items of one audience and that audience's index in one batch: every
 * item and the index change from the versions the browser read, or nothing
 * changes (5.1.1).
 */
async function writeSealed(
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

function answer(c: Context<Env>, result: 'ok' | 'invalid' | 'conflict') {
  if (result === 'invalid') return c.json({ error: 'Invalid request' }, 400)
  if (result === 'conflict')
    return c.json({ error: 'An item or the index changed; read it again' }, 409)
  return c.json({ ok: true as const }, 200)
}

sealedItemsApp.openapi(
  createRoute({
    method: 'put',
    path: '/{id}',
    request: {
      params: z.object({ id }),
      ...body(
        z
          .object({
            expectedVersion: decimal,
            item: sealedRow,
            index: sealedIndex,
          })
          .strict(),
      ),
    },
    responses: { 200: ok, ...errors },
  }),
  async (c) => {
    const { expectedVersion, item, index } = c.req.valid('json')
    return answer(
      c,
      await writeSealed(
        c.env.DB,
        c.get('sealedUserId'),
        c.get('sealedPersonaId'),
        [{ id: c.req.valid('param').id, expectedVersion, item }],
        index,
      ),
    )
  },
)

sealedItemsApp.openapi(
  createRoute({
    method: 'put',
    path: '/',
    request: {
      ...body(
        z
          .object({
            items: z
              .array(
                z
                  .object({ id, expectedVersion: decimal, item: sealedRow })
                  .strict(),
              )
              .min(1)
              .max(MAX_BATCH),
            index: sealedIndex,
          })
          .strict(),
      ),
    },
    responses: { 200: ok, ...errors },
  }),
  async (c) => {
    const { items, index } = c.req.valid('json')
    return answer(
      c,
      await writeSealed(
        c.env.DB,
        c.get('sealedUserId'),
        c.get('sealedPersonaId'),
        items,
        index,
      ),
    )
  },
)
