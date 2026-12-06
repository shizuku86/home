import { beforeEach, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import { maxBlobBytes } from './blobs'
import app from './index'
import { memoryBucket } from './testing/memory-bucket'
import { sqliteD1 } from './testing/sqlite-d1'

// Encrypted photos (blobs.ts): kept for their owner only, once each.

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

const ORIGIN = 'http://localhost:3000'
let env: Record<string, unknown>
let sqlite: ReturnType<typeof sqliteD1>
let media: ReturnType<typeof memoryBucket>

beforeEach(() => {
  sqlite = sqliteD1()
  media = memoryBucket()
  for (const id of ['owner', 'other'])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
  env = {
    DB: sqlite.d1,
    MEDIA: media,
    ENVIRONMENT: 'development',
    WEB_ORIGIN: ORIGIN,
  }
})

const call = (
  path: string,
  method = 'GET',
  body?: unknown,
  {
    user = 'owner',
    expectedUser = user,
  }: { user?: string; expectedUser?: string | null } = {},
) =>
  app.request(
    `/api/v1${path}`,
    {
      method,
      headers: {
        'X-Test-User': user,
        Origin: ORIGIN,
        ...(body instanceof Uint8Array
          ? { 'Content-Type': 'image/png' }
          : { 'Content-Type': 'application/json' }),
        ...(expectedUser ? { 'X-Expected-User': expectedUser } : {}),
      },
      ...(body === undefined
        ? {}
        : { body: body instanceof Uint8Array ? body : JSON.stringify(body) }),
    },
    env,
  )

it('keeps encrypted blobs for their owner only, once each', async () => {
  const id = '22222222-3333-4444-8555-666666666666'
  const bytes = new Uint8Array([1, 2, 3, 4])
  expect((await call(`/blobs/${id}`, 'PUT', bytes)).status).toBe(201)
  // Sent again (an answer lost): accepted; other bytes or user: refused.
  expect((await call(`/blobs/${id}`, 'PUT', bytes)).status).toBe(204)
  expect(
    (await call(`/blobs/${id}`, 'PUT', new Uint8Array([1, 2]))).status,
  ).toBe(409)
  expect(
    (await call(`/blobs/${id}`, 'PUT', bytes, { user: 'other' })).status,
  ).toBe(409)
  const read = await call(`/blobs/${id}`)
  expect(read.status).toBe(200)
  expect(new Uint8Array(await read.arrayBuffer())).toEqual(bytes)
  expect(
    (await call(`/blobs/${id}`, 'GET', undefined, { user: 'other' })).status,
  ).toBe(404)
  expect(
    (await call(`/blobs/${id}`, 'DELETE', undefined, { user: 'other' })).status,
  ).toBe(204)
  expect((await call(`/blobs/${id}`)).status).toBe(200)
  expect((await call(`/blobs/${id}`, 'DELETE')).status).toBe(204)
  expect((await call(`/blobs/${id}`)).status).toBe(404)
  expect(media.objects.size).toBe(0)

  expect((await call('/blobs/not-an-id', 'PUT', bytes)).status).toBe(400)
  expect(
    (await call(`/blobs/${id}`, 'PUT', new Uint8Array(maxBlobBytes + 1)))
      .status,
  ).toBe(413)
  expect(
    (
      await app.request(
        `/api/v1/blobs/${id}`,
        { method: 'PUT', body: bytes },
        env,
      )
    ).status,
  ).toBe(401)
})

it('keeps no row for bytes that were not stored', async () => {
  const id = '33333333-3333-4444-8555-666666666666'
  const bytes = new Uint8Array([9, 9, 9])
  media.fail.put = 1
  expect((await call(`/blobs/${id}`, 'PUT', bytes)).status).toBe(500)
  expect((await call(`/blobs/${id}`)).status).toBe(404)
  // Sent again: stored this time.
  expect((await call(`/blobs/${id}`, 'PUT', bytes)).status).toBe(201)
  expect(
    new Uint8Array(await (await call(`/blobs/${id}`)).arrayBuffer()),
  ).toEqual(bytes)
})
