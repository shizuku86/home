import type { Context, Next } from 'hono'

import type { AuthBindings } from './auth'

/**
 * Library reads are answered with an ETag built from the user's revision
 * and the deploy: the browser keeps the answer and asks again with
 * If-None-Match, and an unchanged library costs one row and a 304.
 *
 * The revision goes up in the same transaction as every change made
 * through the books API (see `withLibraryRevision`), so a change is never
 * saved without it. A change made to the database by hand must raise it
 * too, or the browser keeps the old answer:
 *
 *   UPDATE library_revision SET revision = revision + 1;
 */
export async function libraryEtag(env: AuthBindings, userId: string) {
  const row = await env.DB.prepare(
    'SELECT revision FROM library_revision WHERE user_id = ?',
  )
    .bind(userId)
    .first<{ revision: number }>()
  const deploy = env.CF_VERSION_METADATA?.id ?? 'local'
  return `W/"${deploy}:${userId}:${row?.revision ?? 0}"`
}

/** Whether the request already holds this answer. */
export function matchesEtag(header: string | undefined, etag: string) {
  if (!header) return false
  return header
    .split(',')
    .map((value) => value.trim())
    .some((value) => value === '*' || value === etag)
}

const bumpSql = `INSERT INTO library_revision (user_id, revision) VALUES (?, 1)
  ON CONFLICT(user_id) DO UPDATE SET revision = revision + 1`

const writes = /^\s*(INSERT|UPDATE|DELETE|REPLACE)\b/i

/** The real statement behind a wrapped one, and whether it writes. */
const wrapped = new WeakMap<
  object,
  { statement: D1PreparedStatement; write: boolean }
>()

/**
 * The database as seen by one user's change: every statement that writes,
 * alone or in a batch, is committed in one transaction with a raise of the
 * user's revision. Reads pass through untouched.
 */
export function withLibraryRevision(
  db: D1Database,
  user: string | (() => Promise<string | undefined>),
): D1Database {
  // Looked up at the first write only, so a request refused before any
  // write (invalid input, say) answers as it always did.
  let userId: Promise<string | undefined> | undefined
  const bump = async () => {
    userId ??= typeof user === 'string' ? Promise.resolve(user) : user()
    const id = await userId
    return id ? db.prepare(bumpSql).bind(id) : undefined
  }
  const wrap = (statement: D1PreparedStatement, write: boolean) => {
    const proxy: D1PreparedStatement = new Proxy(statement, {
      get(target, key) {
        if (key === 'bind')
          return (...values: unknown[]) => wrap(target.bind(...values), write)
        if (write && (key === 'run' || key === 'all' || key === 'first'))
          return async (column?: string) => {
            const raise = await bump()
            if (!raise) {
              if (key === 'first') return target.first(column as string)
              return key === 'all' ? target.all() : target.run()
            }
            // `... RETURNING` read by all() or first() comes back here too.
            const [result] = await db.batch([target, raise])
            if (key !== 'first') return result
            const row = (result.results as Record<string, unknown>[]).at(0)
            if (!row) return null
            return column === undefined ? row : row[column]
          }
        if (write && key === 'raw')
          // Not used by any route; refused rather than run outside the
          // revision's transaction.
          return () => {
            throw new Error('raw() is not supported for library writes')
          }
        const value: unknown = Reflect.get(target, key)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })
    wrapped.set(proxy, { statement, write })
    return proxy
  }
  return new Proxy(db, {
    get(target, key) {
      if (key === 'prepare')
        return (sql: string) => wrap(target.prepare(sql), writes.test(sql))
      if (key === 'batch')
        return async (statements: D1PreparedStatement[]) => {
          const real = statements.map(
            (item) => wrapped.get(item)?.statement ?? item,
          )
          const anyWrite = statements.some((item) => wrapped.get(item)?.write)
          const raise = anyWrite ? await bump() : undefined
          if (!raise) return target.batch(real)
          // Appended last, so results keep their positions.
          const results = await target.batch([...real, raise])
          return results.slice(0, real.length)
        }
      const value: unknown = Reflect.get(target, key)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
}

/**
 * For requests that may change books: the handler gets a database that
 * raises the signed-in user's revision with each write, whichever route it
 * is, so no route can forget to. `userIdOf` reads the signed-in user, with
 * the bindings as they were: the session check writes too (it extends the
 * session), and through the wrapped database it would wait for itself.
 */
export function libraryRevisionOnChanges(
  userIdOf: (
    env: AuthBindings,
    headers: Headers,
  ) => Promise<string | undefined>,
) {
  return async (c: Context<{ Bindings: AuthBindings }>, next: Next) => {
    if (
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(c.req.method) &&
      // Absent only in tests that run the app without bindings.
      (c.env as AuthBindings | undefined)?.DB
    ) {
      const original = c.env
      // Per request: the env object itself is shared between requests.
      c.env = {
        ...original,
        DB: withLibraryRevision(original.DB, () =>
          userIdOf(original, c.req.raw.headers),
        ),
      }
    }
    await next()
  }
}
