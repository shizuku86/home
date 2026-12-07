import type { Context } from 'hono'

import type { AuthBindings } from '../auth'

/**
 * The persona a request acts as: the `X-Persona` header, when it names one
 * of the signed-in user's personas; the first persona (the user's own ID)
 * without it. Undefined when it names a persona that is not theirs.
 */
export async function actingPersona(
  db: D1Database,
  userId: string,
  header: string | undefined,
) {
  if (!header || header === userId) return userId
  const row = await db
    .prepare(`SELECT id FROM persona WHERE id = ? AND user_id = ?`)
    .bind(header, userId)
    .first<{ id: string }>()
  return row?.id
}

/**
 * The persona a request acts as (`X-Persona`), or 403 when it names one
 * that is not the user's.
 */
export async function actingPersonaOf<TEnv extends { Bindings: AuthBindings }>(
  c: Context<TEnv>,
  userId: string,
) {
  const persona = await actingPersona(
    c.env.DB,
    userId,
    c.req.header('X-Persona'),
  )
  return persona ?? c.json({ error: 'Not your persona' }, 403)
}
