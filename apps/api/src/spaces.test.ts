import { beforeEach, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
import { sqliteD1 } from './testing/sqlite-d1'

// Where each kind of records is kept (spaces.ts): read, recorded once, the
// first one staying.

vi.mock('./auth', async (importOriginal) => {
  const actual = await importOriginal<typeof AuthModule>()
  return {
    ...actual,
    createAuth: () => ({
      api: {
        getSession: async ({ headers }: { headers: Headers }) => {
          const id = headers.get('X-Test-User')
          return id
            ? { user: { id, email: `${id}@example.invalid`, name: id } }
            : null
        },
      },
    }),
  }
})

const A = '11111111-2222-4333-8444-555555555555'
const B = '66666666-7777-4888-8999-aaaaaaaaaaaa'
const ORIGIN = 'http://localhost:3000'
let sqlite: ReturnType<typeof sqliteD1>
let env: Record<string, unknown>

function users() {
  for (const id of ['owner', 'other'])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
}

beforeEach(() => {
  sqlite = sqliteD1()
  users()
  env = { DB: sqlite.d1, ENVIRONMENT: 'development', WEB_ORIGIN: ORIGIN }
})

const call = (
  path: string,
  method = 'GET',
  body?: unknown,
  {
    user = 'owner',
    expected = true,
  }: { user?: string | null; expected?: boolean } = {},
) =>
  app.request(
    `/api/v1/spaces${path}`,
    {
      method,
      headers: {
        Origin: ORIGIN,
        'Content-Type': 'application/json',
        ...(user ? { 'X-Test-User': user } : {}),
        ...(user && expected && method !== 'GET'
          ? { 'X-Expected-User': user }
          : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env,
  )

it('records where a kind of records is kept, the first one staying', async () => {
  expect(await (await call('/library')).json()).toEqual({ audienceId: null })
  expect(
    await (await call('/library', 'POST', { audienceId: A })).json(),
  ).toEqual({ audienceId: A })
  // Another device, a moment later: told the one already there.
  expect(
    await (await call('/library', 'POST', { audienceId: B })).json(),
  ).toEqual({ audienceId: A })
  expect(await (await call('/library')).json()).toEqual({ audienceId: A })
  // Each kind, and each user, apart.
  expect(await (await call('/items')).json()).toEqual({ audienceId: null })
  expect(await (await call('/monologue')).json()).toEqual({ audienceId: null })
  expect(await (await call('/quotes')).json()).toEqual({ audienceId: null })
  expect(await (await call('/calendar')).json()).toEqual({ audienceId: null })
  expect(
    await (await call('/library', 'GET', undefined, { user: 'other' })).json(),
  ).toEqual({ audienceId: null })
})

it('refuses what is not a kind, a bad audience, another user, or nobody', async () => {
  expect((await call('/photos')).status).toBe(404)
  expect((await call('/photos', 'POST', { audienceId: A })).status).toBe(404)
  expect((await call('/food', 'POST', { audienceId: 'x' })).status).toBe(400)
  expect(
    (await call('/food', 'POST', { audienceId: A, extra: 1 })).status,
  ).toBe(400)
  expect(
    (await call('/food', 'POST', { audienceId: A }, { expected: false }))
      .status,
  ).toBe(400)
  expect((await call('/food', 'GET', undefined, { user: null })).status).toBe(
    401,
  )
  expect(await (await call('/food')).json()).toEqual({ audienceId: null })
})

it('starts from where the records moved before (migration 0049)', async () => {
  sqlite = sqliteD1({ before: '0049' })
  users()
  env = { ...env, DB: sqlite.d1 }
  for (const table of ['library_sealed', 'items_sealed', 'sleep_sealed'])
    sqlite.db
      .prepare(
        `INSERT INTO ${table} (user_id, audience_id, sealed_at) VALUES (?, ?, 1)`,
      )
      .run('owner', table === 'items_sealed' ? B : A)
  sqlite.db
    .prepare(
      `INSERT INTO food_sealed (user_id, audience_id, sealed_at) VALUES (?, ?, 1)`,
    )
    .run('other', B)
  sqlite.migrateRest()
  expect(await (await call('/library')).json()).toEqual({ audienceId: A })
  expect(await (await call('/items')).json()).toEqual({ audienceId: B })
  expect(await (await call('/sleep')).json()).toEqual({ audienceId: A })
  expect(await (await call('/food')).json()).toEqual({ audienceId: null })
  expect(
    await (await call('/food', 'GET', undefined, { user: 'other' })).json(),
  ).toEqual({ audienceId: B })
})
