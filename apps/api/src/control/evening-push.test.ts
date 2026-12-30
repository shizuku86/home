import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'

import { BED_HOUR, LIGHTS_HOUR } from '../../../shared/evening-hours'
import { sqliteD1 } from '../testing/sqlite-d1'
import { eveningPayload, sendEveningPush } from './evening-push'

const at = (clock: string) => Date.parse(`2026-12-30T${clock}:00+09:00`)
const until = Date.parse('2026-12-31T05:00:00+09:00')

describe('the evening’s notifications', () => {
  it('say what the hour is for, and nothing at other hours', () => {
    expect(eveningPayload('u', at('21:59'))).toBeUndefined()
    expect(eveningPayload('u', at('22:00'))).toMatchObject({
      aps: {
        alert: { title: '部屋の明るさを下げる時間です' },
        'content-available': 1,
      },
      user: 'u',
      evening: { until },
    })
    expect(eveningPayload('u', at('23:00'))).toMatchObject({
      aps: {
        alert: { title: '寝る時間です' },
        'interruption-level': 'passive',
      },
      evening: { until },
    })
  })

  it('are due at those hours in Japan', () => {
    const config = readFileSync(
      fileURLToPath(new URL('../../wrangler.jsonc', import.meta.url).href),
      'utf8',
    )
    const crons = [LIGHTS_HOUR, BED_HOUR].map((hour) => `0 ${hour - 9} * * *`)
    expect(config).toContain(
      `"crons": ${JSON.stringify(crons).replace(',', ', ')}`,
    )
  })

  it('go to every user’s devices, and expire when the hour is over', async () => {
    const sqlite = sqliteD1()
    for (const [n, id] of ['a', 'b'].entries()) {
      sqlite.db
        .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
        .run(id, id, `${id}@example.invalid`)
      sqlite.db
        .prepare(
          `INSERT INTO push_device (token, user_id, updated_at) VALUES (?, ?, 0)`,
        )
        .run(String(n).repeat(64), id)
    }
    const pair = (await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair
    const key = Buffer.from(
      await crypto.subtle.exportKey('pkcs8', pair.privateKey),
    ).toString('base64')
    const env = {
      DB: sqlite.d1,
      APNS_PRIVATE_KEY: `-----BEGIN PRIVATE KEY-----\n${key}\n-----END PRIVATE KEY-----\n`,
      APNS_KEY_ID: 'KEY1234567',
    } as never
    const send = vi.fn(async () => new Response(null, { status: 200 }))
    await sendEveningPush(env, at('22:00'), send)
    await sendEveningPush(env, at('23:00'), send)
    const calls = send.mock.calls as unknown as [string, RequestInit][]
    const sent = calls.map(([, init]) => ({
      user: JSON.parse(init.body as string).user as string,
      expires: (init.headers as Record<string, string>)['apns-expiration'],
    }))
    const by = (ms: number) => String(ms / 1000)
    expect(sent.map((s) => s.user).sort()).toEqual(['a', 'a', 'b', 'b'])
    expect(sent.map((s) => s.expires)).toEqual([
      by(at('23:00')),
      by(at('23:00')),
      by(until),
      by(until),
    ])
  })
})
