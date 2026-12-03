import { beforeEach, describe, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
import { sqliteD1 } from './testing/sqlite-d1'

// Sleep settings and taking back a record, against a real SQLite database
// with every migration.

vi.mock('./auth', async (importOriginal) => {
  const actual = await importOriginal<typeof AuthModule>()
  return {
    ...actual,
    createAuth: () => ({
      api: {
        getSession: async ({ headers }: { headers: Headers }) => {
          const id = headers.get('X-Test-User')
          return id ? { user: { id } } : null
        },
      },
    }),
  }
})

let env: Record<string, unknown>

function call(path: string, user: string, method = 'GET', json?: unknown) {
  return app.request(
    `/api/v1/sleep${path}`,
    {
      method,
      headers: {
        'X-Test-User': user,
        ...(json === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: json === undefined ? undefined : JSON.stringify(json),
    },
    env,
  )
}

beforeEach(() => {
  const sqlite = sqliteD1()
  env = { DB: sqlite.d1 }
  for (const id of ['owner', 'other'])
    sqlite.db
      .prepare('INSERT INTO user (id, name, email) VALUES (?, ?, ?)')
      .run(id, id, `${id}@example.invalid`)
})

describe('sleep settings', () => {
  it('starts at 05:00 and asks, and keeps what each person saves', async () => {
    expect(await (await call('/settings', 'owner')).json()).toEqual({
      dayStartHour: 5,
      prompt: true,
      bedtimeLock: false,
    })
    const saved = await call('/settings', 'owner', 'PUT', {
      dayStartHour: 4,
      prompt: false,
      bedtimeLock: true,
    })
    expect(saved.status).toBe(200)
    await call('/settings', 'owner', 'PUT', {
      dayStartHour: 6,
      prompt: false,
      bedtimeLock: true,
    })
    expect(await (await call('/settings', 'owner')).json()).toEqual({
      dayStartHour: 6,
      prompt: false,
      bedtimeLock: true,
    })
    expect(await (await call('/settings', 'other')).json()).toEqual({
      dayStartHour: 5,
      prompt: true,
      bedtimeLock: false,
    })
  })

  it('refuses an hour outside the day', async () => {
    for (const body of [
      { dayStartHour: 24, prompt: true, bedtimeLock: false },
      { dayStartHour: -1, prompt: true, bedtimeLock: false },
      { dayStartHour: 1.5, prompt: true, bedtimeLock: false },
      { dayStartHour: 5 },
      { dayStartHour: 5, prompt: true },
    ])
      expect((await call('/settings', 'owner', 'PUT', body)).status).toBe(400)
  })
})

describe('taking back a record', () => {
  it('deletes only the owner’s own record', async () => {
    const created = await (
      await call('', 'owner', 'POST', { wokeAt: '2026-12-03T07:00:00+09:00' })
    ).json<{ id: string }>()
    expect((await call(`/${created.id}`, 'other', 'DELETE')).status).toBe(404)
    expect((await call(`/${created.id}`, 'owner', 'DELETE')).status).toBe(204)
    expect((await call(`/${created.id}`, 'owner')).status).toBe(404)
    expect((await call(`/${created.id}`, 'owner', 'DELETE')).status).toBe(404)
  })

  it('keeps a record changed since it was seen', async () => {
    const created = await (
      await call('', 'owner', 'POST', { sleptAt: '2026-12-02T23:00:00+09:00' })
    ).json<{ id: string; updatedAt: string; sleptAt: string }>()
    const seen = created.updatedAt
    // Even in the same millisecond, the change is told apart.
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse(seen))
    const edited = await call(`/${created.id}`, 'owner', 'PATCH', {
      sleptAt: created.sleptAt,
      wokeAt: '2026-12-03T07:00:00+09:00',
      expectedUpdatedAt: seen,
    })
    expect(edited.status).toBe(200)
    // Undo from the first view: both refused, the waking time stays.
    const stale = `/${created.id}?expectedUpdatedAt=${encodeURIComponent(seen)}`
    expect((await call(stale, 'owner', 'DELETE')).status).toBe(409)
    expect(
      (
        await call(`/${created.id}`, 'owner', 'PATCH', {
          sleptAt: created.sleptAt,
          wokeAt: null,
          expectedUpdatedAt: seen,
        })
      ).status,
    ).toBe(409)
    const kept = await (
      await call(`/${created.id}`, 'owner')
    ).json<{
      wokeAt: string | null
    }>()
    expect(kept.wokeAt).not.toBeNull()
    vi.restoreAllMocks()
  })
})

describe('one night from おやすみ and おはよう', () => {
  const at = (time: string) => `2026-12-0${time}+09:00`
  const iso = (time: string) => new Date(at(time)).toISOString()

  it('ends the open night, however old the page that pressed it', async () => {
    const night = await (
      await call('', 'owner', 'POST', { sleptAt: at('2T23:30:00') })
    ).json<{ id: string }>()
    const woke = await call('/wake', 'owner', 'POST', {
      wokeAt: at('3T07:00:00'),
    })
    expect(woke.status).toBe(200)
    expect(await woke.json()).toMatchObject({
      kind: 'completed',
      record: {
        id: night.id,
        sleptAt: iso('2T23:30:00'),
        wokeAt: iso('3T07:00:00'),
      },
    })
    // Nothing open any more: a second おはよう stands alone.
    const again = await call('/wake', 'owner', 'POST', {
      wokeAt: at('3T07:05:00'),
    })
    expect(again.status).toBe(201)
    expect(await again.json()).toMatchObject({
      kind: 'created',
      record: { sleptAt: null },
    })
  })

  it('leaves a night that is too old, or another person’s', async () => {
    await call('', 'owner', 'POST', { sleptAt: at('1T23:00:00') })
    await call('', 'other', 'POST', { sleptAt: at('3T01:00:00') })
    const woke = await call('/wake', 'owner', 'POST', {
      wokeAt: at('3T07:00:00'),
    })
    expect(woke.status).toBe(201)
  })

  it('puts a waking time recorded alone into the night before', async () => {
    const night = await (
      await call('', 'owner', 'POST', { sleptAt: at('2T23:30:00') })
    ).json<{ id: string }>()
    const wake = await (
      await call('', 'owner', 'POST', { wokeAt: at('3T07:00:00') })
    ).json<{ id: string }>()
    expect(
      (
        await call('/merge', 'other', 'POST', {
          nightId: night.id,
          wakeId: wake.id,
        })
      ).status,
    ).toBe(404)
    const merged = await call('/merge', 'owner', 'POST', {
      nightId: night.id,
      wakeId: wake.id,
    })
    expect(merged.status).toBe(200)
    expect(await merged.json()).toMatchObject({
      id: night.id,
      wokeAt: iso('3T07:00:00'),
    })
    expect((await call(`/${wake.id}`, 'owner')).status).toBe(404)
    // Done once: a second try finds no separate waking time.
    expect(
      (
        await call('/merge', 'owner', 'POST', {
          nightId: night.id,
          wakeId: wake.id,
        })
      ).status,
    ).toBe(404)
  })

  it('leaves a night with anything recorded after it', async () => {
    await call('', 'owner', 'POST', { sleptAt: at('2T22:00:00') })
    await call('', 'owner', 'POST', { wokeAt: at('3T08:00:00') })
    // Pressed on a page that had not seen the 08:00 record.
    const woke = await call('/wake', 'owner', 'POST', {
      wokeAt: at('3T07:00:00'),
    })
    expect(woke.status).toBe(201)
  })

  it('does not join two records with another one between them', async () => {
    const night = await (
      await call('', 'owner', 'POST', { sleptAt: at('2T22:00:00') })
    ).json<{ id: string }>()
    await call('', 'owner', 'POST', {
      sleptAt: at('3T01:00:00'),
      wokeAt: at('3T03:00:00'),
    })
    const wake = await (
      await call('', 'owner', 'POST', { wokeAt: at('3T07:00:00') })
    ).json<{ id: string }>()
    const merged = await call('/merge', 'owner', 'POST', {
      nightId: night.id,
      wakeId: wake.id,
    })
    expect(merged.status).toBe(409)
    expect((await call(`/${wake.id}`, 'owner')).status).toBe(200)
  })

  it('refuses records that are not one night', async () => {
    const night = await (
      await call('', 'owner', 'POST', { sleptAt: at('1T23:30:00') })
    ).json<{ id: string }>()
    const wake = await (
      await call('', 'owner', 'POST', { wokeAt: at('3T07:00:00') })
    ).json<{ id: string }>()
    expect(
      (
        await call('/merge', 'owner', 'POST', {
          nightId: night.id,
          wakeId: wake.id,
        })
      ).status,
    ).toBe(400)
    expect(
      (
        await call('/merge', 'owner', 'POST', {
          nightId: wake.id,
          wakeId: night.id,
        })
      ).status,
    ).toBe(400)
  })
})

describe('a request for a named user', () => {
  it('is refused when someone else is signed in', async () => {
    const read = (expected: string) =>
      app.request(
        '/api/v1/sleep?limit=100',
        { headers: { 'X-Test-User': 'owner', 'X-Expected-User': expected } },
        env,
      )
    expect((await read('owner')).status).toBe(200)
    expect((await read('other')).status).toBe(409)
  })
})
