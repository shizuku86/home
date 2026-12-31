import { beforeEach, describe, expect, it, vi } from 'vitest'
import { loadSodium } from '@shizuku86/e2ee'

import type * as AuthModule from './auth'
import app from './index'
import { fromBase64Url, toBase64Url } from './inbox/base64url'
import { sqliteD1 } from './testing/sqlite-d1'

// The inbox (docs/food-inbox.md) against a real SQLite database with every
// migration. The session is read from a test header; the way in is
// reached as ChatGPT does, connected by the user.

vi.mock('./auth', async (importOriginal) => {
  const actual = await importOriginal<typeof AuthModule>()
  return {
    ...actual,
    createAuth: () => ({
      api: {
        getSession: async ({ headers }: { headers: Headers }) => {
          const id = headers.get('X-Test-User')
          if (!id) return null
          return { user: { id, email: `${id}@example.invalid`, name: id } }
        },
      },
    }),
  }
})

const WEB = 'http://localhost:3000'

let sqlite: ReturnType<typeof sqliteD1>
let env: Record<string, unknown>
let limited: (key: string) => boolean
const keys = new Map<
  string,
  { publicKey: Uint8Array; privateKey: Uint8Array }
>()

function own(path: string, user: string, method = 'GET') {
  const headers: Record<string, string> = {
    'X-Test-User': user,
    Origin: WEB,
  }
  if (method !== 'GET') headers['X-Expected-User'] = user
  return app.request(`/api/v1/inbox${path}`, { method, headers }, env)
}

/** The address ChatGPT is answered at, and who it says it is. */
const chatGpt = {
  client_id: 'https://chatgpt.com/oauth/client.json',
  redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
}
const MCP = 'http://localhost:8787/api/v1/mcp'
const verifier = 'v'.repeat(43)

async function challengeOf(text: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  )
  return toBase64Url(new Uint8Array(digest))
}

/** The user's answer on the web app's page; `more` changes what was asked. */
async function answer(
  user: string,
  more: Record<string, string | undefined> = {},
  { allowed = true, origin = WEB } = {},
) {
  return app.request(
    '/api/v1/assistant/answer',
    {
      method: 'POST',
      headers: {
        'X-Test-User': user,
        'X-Expected-User': user,
        'Content-Type': 'application/json',
        Origin: origin,
      },
      body: JSON.stringify({
        allowed,
        request: {
          ...chatGpt,
          response_type: 'code',
          code_challenge: await challengeOf(verifier),
          code_challenge_method: 'S256',
          resource: MCP,
          state: 's 1&2',
          ...more,
        },
      }),
    },
    env,
  )
}

const backOf = async (response: Response) =>
  new URL((await response.json<{ redirect: string }>()).redirect)

function token(form: Record<string, string>) {
  return app.request(
    '/api/v1/assistant/token',
    { method: 'POST', body: new URLSearchParams(form) },
    env,
  )
}

const exchange = (code: string, more: Record<string, string> = {}) =>
  token({
    grant_type: 'authorization_code',
    code,
    code_verifier: verifier,
    resource: MCP,
    ...chatGpt,
    ...more,
  })
const refresh = (refresh_token: string, more: Record<string, string> = {}) =>
  token({
    grant_type: 'refresh_token',
    refresh_token,
    client_id: chatGpt.client_id,
    ...more,
  })

interface Tokens {
  access_token: string
  refresh_token: string
}

const codeFor = async (user: string) =>
  (await backOf(await answer(user))).searchParams.get('code')!

/** Connects ChatGPT to the user, as it and the page do. */
async function connect(user: string) {
  const response = await exchange(await codeFor(user))
  expect(response.status).toBe(200)
  return response.json<Tokens>()
}

function mcp(access: string | undefined, message: object) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    'MCP-Protocol-Version': '2025-11-25',
  }
  if (access) headers.Authorization = `Bearer ${access}`
  return app.request(
    MCP,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...message }),
    },
    env,
  )
}

/** The result in an answer: JSON, or one event of a stream. */
async function resultOf<T>(response: Response) {
  expect(response.status).toBe(200)
  const text = await response.text()
  const json = text.startsWith('{')
    ? text
    : text
        .split('\n')
        .find((line) => line.startsWith('data: {'))!
        .slice(6)
  return (JSON.parse(json) as { result: T }).result
}

/** Has ChatGPT use a tool: what it was told. */
async function use(access: string, name: string, input: unknown) {
  const { content, isError = false } = await resultOf<{
    content: { text: string }[]
    isError?: boolean
  }>(
    await mcp(access, {
      method: 'tools/call',
      params: { name, arguments: input },
    }),
  )
  return { text: content[0].text, isError }
}
const addFood = (access: string, food: unknown) =>
  use(access, 'add_usual_food', food)

async function opened(user: string, query = '?meals=1') {
  const sodium = await loadSodium()
  const key = keys.get(user)!
  const { items } = await (
    await own(`/items${query}`, user)
  ).json<{
    items: { id: string; keyVersion: number; sealed: string }[]
  }>()
  return items.map((item) => ({
    id: item.id,
    keyVersion: item.keyVersion,
    ...JSON.parse(
      new TextDecoder().decode(
        sodium.crypto_box_seal_open(
          fromBase64Url(item.sealed),
          key.publicKey,
          key.privateKey,
        ),
      ),
    ),
  }))
}

beforeEach(async () => {
  sqlite = sqliteD1()
  limited = () => false
  env = {
    DB: sqlite.d1,
    AUTH_ALLOWED_EMAIL: 'owner@example.invalid',
    BETTER_AUTH_SECRET: 'test secret',
    AUTH_RATE_LIMITER: {
      limit: async ({ key }: { key: string }) => ({ success: !limited(key) }),
    },
  }
  const sodium = await loadSodium()
  for (const id of ['owner', 'member']) {
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
    const key = sodium.crypto_box_keypair()
    keys.set(id, key)
    sqlite.db
      .prepare(
        `INSERT INTO user_key (user_id, key_version, signing_public,
          receiving_public, certificate_created_at, signature, created_at)
        VALUES (?, 1, ?, ?, 5, ?, 1)`,
      )
      .run(id, `sign-${id}`, toBase64Url(key.publicKey), `sig-${id}`)
  }
})

const natto = {
  name: '納豆',
  quantity: 50,
  unit: 'g',
  price: 40,
  nutrients: { energy: 100, protein: 8.25, salt: null },
}

describe('connecting ChatGPT', () => {
  it('tells ChatGPT where to go, in names that agree', async () => {
    const unauthorized = await mcp(undefined, { method: 'ping' })
    expect(unauthorized.status).toBe(401)
    const url = /resource_metadata="([^"]+)"/.exec(
      unauthorized.headers.get('WWW-Authenticate')!,
    )![1]
    const resource = await (
      await app.request(url, {}, env)
    ).json<{ resource: string; authorization_servers: string[] }>()
    expect(resource.resource).toBe(MCP)
    const server = await (
      await app.request(
        `${resource.authorization_servers[0]}/.well-known/oauth-authorization-server`,
        {},
        env,
      )
    ).json<Record<string, unknown>>()
    expect(server).toMatchObject({
      issuer: resource.authorization_servers[0],
      authorization_endpoint: `${WEB}/connect/chatgpt`,
      code_challenge_methods_supported: ['S256'],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
      token_endpoint_auth_methods_supported: ['none'],
    })
    // The addresses ChatGPT calls, in production.
    const production = await (
      await app.request(
        'https://home.shizuku86.com/.well-known/oauth-protected-resource',
        {},
        { ...env, ENVIRONMENT: 'production' },
      )
    ).json<{ resource: string }>()
    expect(production.resource).toBe('https://home.shizuku86.com/api/v1/mcp')
  })

  it('gives a code to ChatGPT alone, which it changes for tokens once', async () => {
    const back = await backOf(await answer('owner'))
    expect(back.origin + back.pathname).toBe(chatGpt.redirect_uri)
    expect(back.searchParams.get('iss')).toBe('http://localhost:8787')
    expect(back.searchParams.get('state')).toBe('s 1&2')
    const state = async () =>
      (
        await app.request(
          '/api/v1/assistant',
          { headers: { 'X-Test-User': 'owner' } },
          env,
        )
      ).json()
    expect(await state()).toEqual({ connectedAt: null, url: MCP })
    const code = back.searchParams.get('code')!
    const tokens = await exchange(code)
    expect(tokens.headers.get('Cache-Control')).toBe('no-store')
    const { access_token: access } = await tokens.json<Tokens>()
    expect((await mcp(access, { method: 'ping' })).status).toBe(200)
    expect(await state()).toEqual({
      connectedAt: expect.any(Number),
      url: MCP,
    })
    // Neither the code nor a token is in the database.
    const kept = JSON.stringify(
      sqlite.db.prepare(`SELECT * FROM assistant_token`).all(),
    )
    expect(kept).not.toContain(code)
    expect(kept).not.toContain(access)
    // Used again, someone has a copy: the connection ends.
    expect((await exchange(code)).status).toBe(400)
    expect((await mcp(access, { method: 'ping' })).status).toBe(401)
  })

  it('sends nothing to anyone but ChatGPT', async () => {
    for (const wrong of [
      { client_id: 'https://evil.example/client.json' },
      { redirect_uri: 'https://evil.example/' },
      { redirect_uri: `${chatGpt.redirect_uri}.evil.example` },
      { redirect_uri: 'https://chatgpt.com/connector/oauth/abc' },
      { client_id: 'https://chatgpt.com/oauth/abc/client.json' },
      {
        client_id: 'https://chatgpt.com/oauth/abc/client.json',
        redirect_uri: 'https://chatgpt.com/connector/oauth/other',
      },
    ])
      expect((await answer('owner', wrong)).status).toBe(400)
    // The pair of one connection is ChatGPT's too.
    const one = await answer('owner', {
      client_id: 'https://chatgpt.com/oauth/abc/client.json',
      redirect_uri: 'https://chatgpt.com/connector/oauth/abc',
    })
    expect((await backOf(one)).searchParams.has('code')).toBe(true)
    // Nor is it allowed from another page.
    expect(
      (await answer('owner', {}, { origin: 'https://evil.example' })).status,
    ).toBe(403)
  })

  it('answers a refusal, or a request it does not take, without a code', async () => {
    const errorOf = async (response: Response) => {
      const { searchParams } = await backOf(response)
      expect(searchParams.has('code')).toBe(false)
      expect(searchParams.get('iss')).toBe('http://localhost:8787')
      return searchParams.get('error')
    }
    expect(await errorOf(await answer('owner', {}, { allowed: false }))).toBe(
      'access_denied',
    )
    expect(
      await errorOf(await answer('owner', { code_challenge_method: 'plain' })),
    ).toBe('invalid_request')
    expect(
      await errorOf(await answer('owner', { code_challenge: undefined })),
    ).toBe('invalid_request')
    expect(
      await errorOf(await answer('owner', { resource: 'https://x.example' })),
    ).toBe('invalid_target')
    expect(
      await errorOf(await answer('owner', { response_type: 'token' })),
    ).toBe('unsupported_response_type')
  })

  it('refuses a code with another verifier, client or address, or too late', async () => {
    for (const wrong of [
      { code_verifier: 'w'.repeat(43) },
      { client_id: 'https://chatgpt.com/oauth/abc/client.json' },
      { redirect_uri: 'https://chatgpt.com/connector/oauth/abc' },
      { resource: 'https://x.example' },
      { grant_type: 'client_credentials' },
    ] as Record<string, string>[])
      expect((await exchange(await codeFor('owner'), wrong)).status).toBe(400)
    const code = await codeFor('owner')
    sqlite.db.prepare(`UPDATE assistant_token SET expires_at = 1`).run()
    expect((await exchange(code)).status).toBe(400)
    // A code is not a token.
    expect((await mcp(await codeFor('owner'), { method: 'ping' })).status).toBe(
      401,
    )
  })

  const pings = async ({ access_token }: Tokens) =>
    (await mcp(access_token, { method: 'ping' })).status
  const renewed = async ({ refresh_token }: Tokens) => {
    const response = await refresh(refresh_token)
    expect(response.status).toBe(200)
    return response.json<Tokens>()
  }

  it('renews its tokens, and ends when an old one is used again later', async () => {
    const first = await connect('owner')
    const second = await renewed(first)
    expect(await pings(second)).toBe(200)
    expect(
      (await refresh(second.refresh_token, { client_id: 'other' })).status,
    ).toBe(400)
    // An access token does not renew.
    expect((await refresh(second.access_token)).status).toBe(400)
    sqlite.db
      .prepare(`UPDATE assistant_token SET used_at = 1 WHERE used_at > 1`)
      .run()
    expect((await refresh(first.refresh_token)).status).toBe(400)
    expect(await pings(second)).toBe(401)
  })

  it('answers a refresh token again at once, but keeps one line only', async () => {
    const first = await connect('owner')
    const lost = await renewed(first)
    const again = await renewed(first)
    // The first answer is no longer good; the second goes on.
    expect(await pings(lost)).toBe(401)
    expect(await pings(again)).toBe(200)
    const next = await renewed(again)
    expect(await pings(next)).toBe(200)
    // Someone still has the first answer: the connection ends for both.
    expect((await refresh(lost.refresh_token)).status).toBe(400)
    expect(await pings(next)).toBe(401)
    expect((await refresh(next.refresh_token)).status).toBe(400)
  })

  it('keeps one pair of two sent at the same moment, in either order', async () => {
    const live = () =>
      sqlite.db
        .prepare(
          `SELECT kind, COUNT(*) AS n FROM assistant_token
          WHERE kind != 'code' AND used_at IS NULL
          GROUP BY kind ORDER BY kind`,
        )
        .all()
    const one = [
      { kind: 'access', n: 1 },
      { kind: 'refresh', n: 1 },
    ]
    const first = await connect('owner')
    // The same token twice.
    await Promise.all([renewed(first), renewed(first)])
    expect(live()).toEqual(one)
    // A copy of the old one, and the one that took its place: one pair, or
    // none when the copy retires the other just as it is used.
    for (const copyFirst of [true, false]) {
      const old = await connect('owner')
      const next = await renewed(old)
      const answers = await Promise.all(
        (copyFirst ? [old, next] : [next, old]).map(({ refresh_token }) =>
          refresh(refresh_token),
        ),
      )
      const left = live()
      if (left.length) expect(left).toEqual(one)
      const pairs = await Promise.all(
        answers
          .filter(({ status }) => status === 200)
          .map((response) => response.json<Tokens>()),
      )
      const works = await Promise.all(pairs.map(pings))
      expect(works.filter((status) => status === 200)).toHaveLength(
        left.length ? 1 : 0,
      )
    }
  })

  it('ends by the user, when connected anew, or with an old access token', async () => {
    const first = await connect('owner')
    const second = await connect('owner')
    const member = await connect('member')
    const works = async ({ access_token }: Tokens) =>
      (await mcp(access_token, { method: 'ping' })).status === 200
    expect(await works(first)).toBe(false)
    expect(await works(second)).toBe(true)
    // Asking again and not finishing leaves the one in use.
    await codeFor('owner')
    expect(await works(second)).toBe(true)
    await app.request(
      '/api/v1/assistant',
      {
        method: 'DELETE',
        headers: {
          'X-Test-User': 'owner',
          'X-Expected-User': 'owner',
          Origin: WEB,
        },
      },
      env,
    )
    expect(await works(second)).toBe(false)
    expect((await refresh(second.refresh_token)).status).toBe(400)
    expect(await works(member)).toBe(true)
    sqlite.db
      .prepare(
        `UPDATE assistant_token SET expires_at = 1 WHERE kind = 'access'`,
      )
      .run()
    expect(await works(member)).toBe(false)
  })

  it('offers two tools, both writing, and says how to use them', async () => {
    const { access_token: access } = await connect('owner')
    const start = await resultOf<{ instructions: string }>(
      await mcp(access, {
        method: 'initialize',
        params: {
          protocolVersion: '2025-11-25',
          capabilities: {},
          clientInfo: { name: 'test', version: '1' },
        },
      }),
    )
    expect(start.instructions.slice(0, 512)).toContain('add_usual_food')
    expect(start.instructions).toContain('search the web')
    const { tools } = await resultOf<{
      tools: {
        name: string
        inputSchema: { properties: Record<string, object> }
        annotations: { readOnlyHint: boolean }
      }[]
    }>(await mcp(access, { method: 'tools/list' }))
    expect(tools.map(({ name }) => name)).toEqual([
      'record_meal',
      'add_usual_food',
    ])
    for (const tool of tools) expect(tool.annotations.readOnlyHint).toBe(false)
    expect(Object.keys(tools[0].inputSchema.properties)).toEqual([
      'foods',
      'dishes',
      'daysAgo',
      'date',
      'note',
      'mealKind',
      'price',
    ])
    expect(JSON.stringify(tools[0].inputSchema)).toContain('vitaminC mg')
    // The nutrients' names once a tool, not again for a dish's foods.
    expect(
      JSON.stringify(tools[0].inputSchema).match(/vitaminC mg/g),
    ).toHaveLength(1)
    expect(start.instructions).toContain('in dishes, each ingredient')
    // Read with every conversation: kept short.
    expect(JSON.stringify(tools).length).toBeLessThan(16_000)
    expect((await use(access, 'read_meals', {})).isError).toBe(true)
  })
})

describe('the inbox', () => {
  it('takes a food, sealed so only the user opens it', async () => {
    const { access_token: token } = await connect('owner')
    expect(await addFood(token, natto)).toMatchObject({ isError: false })
    // The server keeps it sealed: not a word of it in the clear.
    const row = sqlite.db.prepare(`SELECT sealed FROM inbox_item`).get() as {
      sealed: string
    }
    expect(row.sealed).not.toContain('natto')
    expect(atob(row.sealed.replace(/-/g, '+').replace(/_/g, '/'))).not.toMatch(
      /quantity/,
    )
    const [item] = await opened('owner')
    expect(item).toMatchObject({
      keyVersion: 1,
      type: 'food',
      food: {
        name: '納豆',
        quantity: 50,
        unit: 'g',
        price: 40,
        nutrients: { energy: 100, protein: 8.25, salt: null },
      },
    })
    // Another user sees none of it.
    expect(await opened('member')).toEqual([])
  })

  it('rounds amounts to what the app keeps, and says what is wrong', async () => {
    const { access_token: token } = await connect('owner')
    await addFood(token, {
      name: ' 麦茶 ',
      quantity: 1.004,
      ml: 500,
      price: 99.6,
      nutrients: { energy: 0.12345, caffeine: 20, water: 499 },
    })
    expect((await opened('owner'))[0].food).toEqual({
      name: '麦茶',
      quantity: 1,
      unit: '',
      ml: 500,
      price: 100,
      nutrients: { energy: 0.123, caffeine: 20, water: 499 },
    })
    const wrong = await addFood(token, { name: '', quantity: -1, extra: 1 })
    expect(wrong.isError).toBe(true)
    expect(wrong.text).toContain('- name:')
    expect(wrong.text).toContain('- quantity:')
    expect(
      (await addFood(token, { ...natto, nutrients: { kcal: 1 } })).isError,
    ).toBe(true)
    expect(await opened('owner')).toHaveLength(1)
  })

  it('takes a meal, for the day it is in Japan unless another is said', async () => {
    vi.useFakeTimers({
      now: Date.parse('2026-12-27T16:00:00Z'),
      toFake: ['Date'],
    })
    try {
      const { access_token: token } = await connect('owner')
      const meal = (sent: object) => use(token, 'record_meal', sent)
      const foods = [
        { name: '納豆' },
        { name: 'ご飯', quantity: 150, unit: 'g' },
      ]
      const told = async (sent: object) => (await meal(sent)).text
      expect(await told({ foods, mealKind: 'lunch' })).toContain('2026-12-28')
      expect(await told({ foods, mealKind: 'snack', daysAgo: 1 })).toContain(
        '2026-12-27',
      )
      expect(
        await told({ note: 'パン', mealKind: 'breakfast', date: '2026-12-20' }),
      ).toContain('2026-12-20')
      const came = await opened('owner')
      expect(came).toHaveLength(3)
      expect(came).toContainEqual(
        expect.objectContaining({
          type: 'meal',
          meal: { foods, mealKind: 'lunch', recordedOn: '2026-12-28' },
        }),
      )
      const mealKind = 'lunch'
      // Nothing eaten; a day to come, of the wrong year, or not a day.
      for (const wrong of [
        { mealKind },
        { foods, mealKind, date: '2026-12-29' },
        { foods, mealKind, date: '2025-12-28' },
        { foods, mealKind, date: '2026-02-30' },
        { foods, mealKind, date: '2026-12-28', daysAgo: 0 },
        { foods, mealKind: 'brunch' },
        // For how much, is not said.
        { foods: [{ name: '納豆', nutrients: { energy: 90 } }], mealKind },
      ])
        expect((await meal(wrong)).isError).toBe(true)
      expect(await told({ foods, mealKind, date: '2025-12-28' })).toContain(
        'today is 2026-12-28',
      )
      // Which meal it was is asked, not guessed.
      const unsaid = await meal({ foods })
      expect(unsaid.isError).toBe(true)
      expect(unsaid.text).toContain('ask the user')
      expect(await opened('owner')).toHaveLength(3)
    } finally {
      vi.useRealTimers()
    }
  })

  it('takes the dishes of a meal, as foods that say which they are in', async () => {
    const { access_token: token } = await connect('owner')
    const send = (sent: object) =>
      use(token, 'record_meal', { mealKind: 'dinner', ...sent })
    const rice = { name: 'ご飯', quantity: 150, unit: 'g' }
    const beef = { name: '牛肉', quantity: 80, unit: 'g' }
    const onion = {
      name: '玉ねぎ',
      quantity: 50,
      unit: 'g',
      nutrients: { energy: 17 },
    }
    const sent = await send({
      foods: [rice],
      dishes: [
        {
          name: 'カレー',
          ingredients: [beef, { ...onion, quantityAssumed: true }],
        },
      ],
    })
    expect(sent.isError).toBe(false)
    expect((await send({ dishes: [] })).isError).toBe(true)
    for (const dishes of [
      [{ name: 'カレー', ingredients: [] }],
      [{ name: ' ', ingredients: [beef] }],
      // How much is always said, of what is in a dish.
      [{ name: 'カレー', ingredients: [{ name: '牛肉' }] }],
      [{ name: 'カレー', ingredients: Array(31).fill(beef) }],
      [
        { name: 'カレー', ingredients: Array(20).fill(beef) },
        { name: '肉じゃが', ingredients: Array(10).fill(beef) },
      ],
    ])
      expect((await send({ foods: [rice], dishes })).isError).toBe(true)
    const [came, ...more] = await opened('owner')
    expect(more).toEqual([])
    // 30 in all are taken: as many as any page open now keeps.
    const full = [{ name: '鍋', ingredients: Array(29).fill(beef) }]
    expect((await send({ foods: [rice], dishes: full })).isError).toBe(false)
    expect(came).toMatchObject({
      meal: {
        foods: [
          rice,
          { ...beef, dish: 'カレー' },
          { ...onion, dish: 'カレー' },
        ],
      },
    })
    expect(JSON.stringify(came)).not.toContain('quantityAssumed')
  })

  it('gives meals only to a page that takes them', async () => {
    const { access_token: token } = await connect('owner')
    await addFood(token, natto)
    await use(token, 'record_meal', {
      note: 'カレー',
      mealKind: 'dinner',
    })
    const kinds = async (query: string) =>
      (await opened('owner', query)).map(({ type }) => type).sort()
    expect(await kinds('')).toEqual(['food'])
    expect(await kinds('?meals=1')).toEqual(['food', 'meal'])
  })

  it('refuses too many at once, and a user without keys', async () => {
    const { access_token: token } = await connect('owner')
    limited = (key) => key === 'inbox:owner'
    expect((await addFood(token, natto)).text).toContain('Wait a minute')
    limited = (key) => key.startsWith('assistant-token:')
    expect((await exchange('x')).status).toBe(429)
    limited = () => false
    sqlite.db.prepare(`DELETE FROM user_key WHERE user_id = 'owner'`).run()
    expect((await addFood(token, natto)).isError).toBe(true)
    expect(sqlite.db.prepare(`SELECT 1 FROM inbox_item`).all()).toEqual([])
  })

  it('holds 200 at most, however many come at once', async () => {
    const { access_token: token } = await connect('owner')
    const insert = sqlite.db.prepare(
      `INSERT INTO inbox_item (id, user_id, key_version, sealed, created_at)
      VALUES (?, 'owner', 1, 'x', 0)`,
    )
    for (let i = 0; i < 198; i++) insert.run(`old-${i}`)
    const answers = await Promise.all(
      Array.from({ length: 5 }, () => addFood(token, natto)),
    )
    expect(answers.filter(({ isError }) => !isError)).toHaveLength(2)
    expect(
      sqlite.db
        .prepare(`SELECT COUNT(*) AS n FROM inbox_item WHERE user_id = 'owner'`)
        .get(),
    ).toEqual({ n: 200 })
  })

  it('is emptied by its user only, from the web app only', async () => {
    const { access_token: token } = await connect('owner')
    await addFood(token, natto)
    const [item] = await opened('owner')
    // Someone else's delete leaves it.
    await own(`/items/${item.id}`, 'member', 'DELETE')
    expect(await opened('owner')).toHaveLength(1)
    // Not from another page.
    const elsewhere = await app.request(
      `/api/v1/inbox/items/${item.id}`,
      {
        method: 'DELETE',
        headers: { 'X-Test-User': 'owner', 'X-Expected-User': 'owner' },
      },
      env,
    )
    expect(elsewhere.status).toBe(403)
    expect((await own(`/items/${item.id}`, 'owner', 'DELETE')).status).toBe(200)
    expect(await opened('owner')).toEqual([])
  })
})
