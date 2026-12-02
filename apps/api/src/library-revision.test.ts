import { beforeEach, describe, expect, it, vi } from 'vitest'

import { booksApp } from './books'
import { matchesEtag, withLibraryRevision } from './library-revision'

const { session } = vi.hoisted(() => ({ session: vi.fn() }))
// The session check sees the bindings it was given, as the real one does.
vi.mock('./auth', () => ({
  createAuth: (env: unknown) => ({
    api: { getSession: () => session(env) },
  }),
}))

/** A fake D1 that records every statement; the revision is 3. */
function database() {
  const ran: { sql: string; values: unknown[] }[] = []
  const statement = (sql: string) => {
    const self = {
      sql,
      values: [] as unknown[],
      bind: (...values: unknown[]) => {
        self.values = values
        return self
      },
      first: async () => {
        ran.push({ sql, values: self.values })
        if (sql.includes('FROM library_revision')) return { revision: 3 }
        return sql.includes('RETURNING') ? { id: 'b1' } : null
      },
      all: async () => {
        ran.push({ sql, values: self.values })
        return { results: [] }
      },
      run: async () => {
        ran.push({ sql, values: self.values })
        return { meta: { changes: 1 } }
      },
    }
    return self
  }
  const batches: { sql: string; values: unknown[] }[][] = []
  return {
    ran,
    batches,
    /** When set, a batch that raises the revision fails as a whole. */
    failBumps: false,
    prepare: (sql: string) => statement(sql),
    async batch(statements: { sql: string; values: unknown[] }[]) {
      if (
        this.failBumps &&
        statements.some((item) => item.sql.includes('library_revision'))
      )
        throw new Error('D1 failed')
      batches.push(statements)
      ran.push(...statements)
      return statements.map((item) => ({
        meta: { changes: 1 },
        results: item.sql.includes('RETURNING') ? [{ id: 'b1' }] : [],
      }))
    },
  }
}

const env = (db: ReturnType<typeof database>) => ({
  DB: db,
  CF_VERSION_METADATA: { id: 'deploy-7' },
})

beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
})

describe('library ETag', () => {
  const etag = 'W/"deploy-7:owner:3"'

  it('sends the ETag with the list, kept but checked each time', async () => {
    const db = database()
    const response = await booksApp.request('/', {}, env(db))
    expect(response.status).toBe(200)
    expect(response.headers.get('ETag')).toBe(etag)
    expect(response.headers.get('Cache-Control')).toBe('private, no-cache')
  })

  it('answers 304 from one row when the list is unchanged', async () => {
    const db = database()
    const response = await booksApp.request(
      '/',
      { headers: { 'If-None-Match': etag } },
      env(db),
    )
    expect(response.status).toBe(304)
    expect(await response.text()).toBe('')
    // Only whether the library moved and the revision were read, none of
    // the books.
    expect(db.ran.map((item) => item.sql)).toEqual([
      expect.stringContaining('FROM library_sealed'),
      expect.stringContaining('FROM library_revision'),
    ])
  })

  it('reads the books again after a change or a new deploy', async () => {
    const changed = database()
    const stale = await booksApp.request(
      '/',
      { headers: { 'If-None-Match': 'W/"deploy-7:owner:2"' } },
      env(changed),
    )
    expect(stale.status).toBe(200)

    const redeployed = await booksApp.request(
      '/',
      { headers: { 'If-None-Match': 'W/"deploy-6:owner:3"' } },
      env(database()),
    )
    expect(redeployed.status).toBe(200)
  })

  it("never answers 304 to another user's ETag", async () => {
    session.mockResolvedValue({ user: { id: 'friend' } })
    const response = await booksApp.request(
      '/',
      { headers: { 'If-None-Match': etag } },
      env(database()),
    )
    expect(response.status).toBe(200)
  })

  it('answers 304 for one book as well', async () => {
    const response = await booksApp.request(
      '/b1',
      { headers: { 'If-None-Match': etag } },
      env(database()),
    )
    expect(response.status).toBe(304)
  })
})

describe('library revision', () => {
  const isBump = (item: { sql: string }) =>
    item.sql.includes('INSERT INTO library_revision')
  const bulk = (db: ReturnType<typeof database>, body: unknown) =>
    booksApp.request(
      '/bulk',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      env(db),
    )

  it('goes up in the same transaction as the change', async () => {
    const db = database()
    const response = await bulk(db, {
      ids: ['a'],
      changes: { publisher: '集英社' },
    })
    expect(response.status).toBe(200)
    // The change and the raise are one batch, the raise last.
    expect(db.batches).toHaveLength(1)
    const [batch] = db.batches
    expect(batch[0].sql).toMatch(/^\s*UPDATE book SET/)
    expect(batch.at(-1)).toMatchObject({ values: ['owner'] })
    expect(isBump(batch.at(-1)!)).toBe(true)
  })

  it('goes up with a change made by a single statement too', async () => {
    const db = database()
    const response = await booksApp.request(
      '/b1',
      { method: 'DELETE' },
      env(db),
    )
    expect(response.status).toBe(204)
    expect(db.batches).toHaveLength(1)
    expect(db.batches[0][0].sql).toContain('DELETE FROM book')
    expect(isBump(db.batches[0][1])).toBe(true)
  })

  it('never saves a change without it', async () => {
    const db = database()
    db.failBumps = true
    const response = await bulk(db, {
      ids: ['a'],
      changes: { publisher: '集英社' },
    })
    expect(response.status).toBe(500)
    // The batch failed as one: nothing of the change was saved.
    expect(db.batches).toEqual([])
  })

  it('stays after a refused change or a read', async () => {
    const refused = database()
    await bulk(refused, { ids: [], changes: {} })
    expect(refused.ran.filter(isBump)).toEqual([])

    const read = database()
    await booksApp.request('/', {}, env(read))
    expect(read.ran.filter(isBump)).toEqual([])
  })
})

describe('the wrapped database', () => {
  it('does not wait for itself when the session check writes', async () => {
    // Better Auth extends the session with an UPDATE while checking it.
    session.mockImplementation(async (bindings: { DB: D1Database }) => {
      await bindings.DB.prepare('UPDATE session SET expires_at = ?')
        .bind(1)
        .run()
      return { user: { id: 'owner' } }
    })
    const db = database()
    const response = await booksApp.request(
      '/bulk',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: ['a'], changes: { publisher: '集英社' } }),
      },
      env(db),
    )
    expect(response.status).toBe(200)
  })

  it('keeps writes read back with RETURNING in the transaction', async () => {
    const db = database()
    const wrapped = withLibraryRevision(db as unknown as D1Database, 'owner')
    const id = await wrapped
      .prepare('UPDATE book SET title = ? WHERE id = ? RETURNING id')
      .bind('新', 'b1')
      .first<string>('id')
    expect(id).toBe('b1')
    const all = await wrapped
      .prepare('DELETE FROM book WHERE id = ? RETURNING id')
      .bind('b1')
      .all()
    expect(all.results).toEqual([{ id: 'b1' }])
    // Each went in one batch with the raise.
    expect(db.batches.map((batch) => batch.length)).toEqual([2, 2])
    expect(() =>
      wrapped.prepare('UPDATE book SET title = ?').bind('x').raw(),
    ).toThrow(/raw\(\) is not supported/)
  })
})

describe('matchesEtag', () => {
  it('takes any of a list, or *', () => {
    expect(matchesEtag('W/"a", W/"b"', 'W/"b"')).toBe(true)
    expect(matchesEtag('*', 'W/"b"')).toBe(true)
    expect(matchesEtag('W/"a"', 'W/"b"')).toBe(false)
    expect(matchesEtag(undefined, 'W/"b"')).toBe(false)
  })
})
