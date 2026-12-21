import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sqliteD1 } from '../testing/sqlite-d1'
import { controlPayload, sendControlPush } from './control-push'
import { sendSleepPush, sleepPayload } from './sleep-push'

// Telling the phones, against a real SQLite database and a fake APNs.

let sqlite: ReturnType<typeof sqliteD1>
let privateKey: string

const token = (n: number) => String(n).repeat(64).slice(0, 64)

async function pem() {
  const pair = (await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair
  const bytes = new Uint8Array(
    (await crypto.subtle.exportKey('pkcs8', pair.privateKey)) as ArrayBuffer,
  )
  const body = btoa(String.fromCharCode(...bytes))
  return `-----BEGIN PRIVATE KEY-----\n${body}\n-----END PRIVATE KEY-----\n`
}

const env = (withKey = true) =>
  ({
    DB: sqlite.d1,
    ...(withKey
      ? { APNS_PRIVATE_KEY: privateKey, APNS_KEY_ID: 'KEY1234567' }
      : {}),
  }) as never

beforeEach(async () => {
  sqlite = sqliteD1()
  privateKey = await pem()
  for (const id of ['owner', 'member'])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
  const add = sqlite.db.prepare(
    `INSERT INTO push_device (token, user_id, updated_at) VALUES (?, ?, 0)`,
  )
  add.run(token(1), 'owner')
  add.run(token(2), 'owner')
  add.run(token(3), 'member')
})

const devices = () =>
  (
    sqlite.db.prepare(`SELECT token FROM push_device ORDER BY token`).all() as {
      token: string
    }[]
  ).map((row) => row.token)

describe('telling the phones', () => {
  it('sends the hold to each of the user’s devices only', async () => {
    const send = vi.fn(async () => new Response(null, { status: 200 }))
    const now = { controlled: true, changedAt: 42 }
    await sendControlPush(env(), 'owner', now, send)
    expect(send).toHaveBeenCalledTimes(2)
    const calls = send.mock.calls as unknown as [string, RequestInit][]
    expect(calls.map(([url]) => url).sort()).toEqual([
      `https://api.push.apple.com/3/device/${token(1)}`,
      `https://api.push.apple.com/3/device/${token(2)}`,
    ])
    const [, init] = calls[0]
    const headers = init.headers as Record<string, string>
    expect(headers['apns-topic']).toBe('com.shizuku86.home')
    expect(headers['apns-push-type']).toBe('alert')
    expect(headers.authorization).toMatch(/^bearer [\w-]+\.[\w-]+\.[\w-]+$/)
    expect(JSON.parse(init.body as string)).toEqual(
      controlPayload('owner', now),
    )
  })

  it('signs the token as Apple reads it', async () => {
    const send = vi.fn(async () => new Response(null, { status: 200 }))
    await sendControlPush(
      env(),
      'member',
      { controlled: false, changedAt: 1 },
      send,
    )
    const [, init] = (send.mock.calls as unknown as [string, RequestInit][])[0]
    const jwt = (init.headers as Record<string, string>).authorization.slice(7)
    const [head, claims, signature] = jwt.split('.')
    const read = (part: string) =>
      JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')))
    expect(read(head)).toEqual({ alg: 'ES256', kid: 'KEY1234567' })
    expect(read(claims).iss).toBe('54V522KY3M')
    // r‖s: 64 bytes.
    expect(atob(signature.replace(/-/g, '+').replace(/_/g, '/')).length).toBe(
      64,
    )
  })

  it('forgets a device Apple says is gone', async () => {
    const send = vi.fn(async (url: string) =>
      url.endsWith(token(1))
        ? new Response(null, { status: 410 })
        : new Response(JSON.stringify({ reason: 'BadDeviceToken' }), {
            status: 400,
          }),
    )
    await sendControlPush(
      env(),
      'owner',
      { controlled: true, changedAt: 1 },
      send as never,
    )
    expect(devices()).toEqual([token(3)])
  })

  it('keeps a device when sending failed for another reason', async () => {
    const send = vi.fn(async () => {
      throw new Error('offline')
    })
    await sendControlPush(
      env(),
      'owner',
      { controlled: true, changedAt: 1 },
      send,
    )
    expect(devices()).toHaveLength(3)
  })

  it('sends a press of おやすみ the same way, under its own thread', async () => {
    const send = vi.fn(async () => new Response(null, { status: 200 }))
    const press = { asleep: true, at: 41, changedAt: 42 }
    await sendSleepPush(env(), 'member', press, send)
    const calls = send.mock.calls as unknown as [string, RequestInit][]
    expect(calls).toHaveLength(1)
    const [, init] = calls[0]
    expect((init.headers as Record<string, string>)['apns-collapse-id']).toBe(
      'sleep',
    )
    const payload = JSON.parse(init.body as string)
    expect(payload).toEqual(sleepPayload('member', press))
    expect(payload.aps.alert.title).toBe('おやすみ中です')
    expect(
      sleepPayload('member', { ...press, asleep: false }).aps.alert.title,
    ).toBe('おはようございます')
  })

  it('sends nothing without the APNs key', async () => {
    const send = vi.fn()
    await sendControlPush(
      env(false),
      'owner',
      { controlled: true, changedAt: 1 },
      send as never,
    )
    expect(send).not.toHaveBeenCalled()
  })
})
