import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import type * as AuthModule from './auth'
import app from './index'
import { dailyLimits, dayInJapan } from './consult/usage'
import { sqliteD1 } from './testing/sqlite-d1'

// Asking an AI about one's records (consult.ts), against stand-ins for the
// AI services' HTTP APIs: what is sent there, what comes back, the limits,
// and that nothing asked is kept or logged.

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
let sqlite: ReturnType<typeof sqliteD1>
let env: Record<string, unknown>
let logged: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  sqlite = sqliteD1()
  for (const id of ['owner', 'other'])
    sqlite.db
      .prepare(`INSERT INTO user (id, name, email) VALUES (?, ?, ?)`)
      .run(id, id, `${id}@example.invalid`)
  env = {
    DB: sqlite.d1,
    ENVIRONMENT: 'development',
    WEB_ORIGIN: ORIGIN,
    ANTHROPIC_API_KEY: 'claude-key',
    OPENAI_API_KEY: 'openai-key',
  }
  logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const question = {
  service: 'claude',
  records: '2026-12-27: SECRET-MEAL',
  messages: [{ role: 'user', text: 'SECRET-QUESTION' }],
}

const call = (
  method: 'GET' | 'POST',
  body?: unknown,
  headers: Record<string, string> = {},
) =>
  app.request(
    '/api/v1/consult',
    {
      method,
      headers: {
        Origin: ORIGIN,
        'Content-Type': 'application/json',
        'X-Test-User': 'owner',
        'X-Expected-User': 'owner',
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env,
  )

/** Answers the AI services' requests; what each was sent. */
function serve(answer: () => Response) {
  const sent: { url: string; headers: Headers; body: any }[] = []
  vi.stubGlobal(
    'fetch',
    async (input: string | URL | Request, init?: RequestInit) => {
      sent.push({
        url: input instanceof Request ? input.url : String(input),
        headers: new Headers(init?.headers),
        body: JSON.parse(String(init?.body)),
      })
      return answer()
    },
  )
  return sent
}

const events = (list: { type: string; [key: string]: unknown }[]) =>
  new Response(
    list
      .map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
      .join(''),
    { headers: { 'Content-Type': 'text/event-stream' } },
  )

const claudeSays = (texts: string[], stop = 'end_turn') =>
  events([
    {
      type: 'message_start',
      message: {
        id: 'msg',
        type: 'message',
        role: 'assistant',
        model: 'm',
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 0 },
      },
    },
    {
      type: 'content_block_start',
      index: 0,
      content_block: { type: 'text', text: '' },
    },
    ...texts.map((text) => ({
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text },
    })),
    { type: 'content_block_stop', index: 0 },
    {
      type: 'message_delta',
      delta: { stop_reason: stop, stop_sequence: null },
      usage: { output_tokens: 3 },
    },
    { type: 'message_stop' },
  ])

const openAiSays = (texts: string[]) =>
  events([
    ...texts.map((delta, i) => ({
      type: 'response.output_text.delta',
      delta,
      sequence_number: i,
    })),
    { type: 'response.completed', response: { id: 'r', output: [] } },
  ])

const lines = async (response: Response) =>
  (await response.text())
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as unknown)

const used = (user = 'owner') =>
  (
    sqlite.db
      .prepare('SELECT count FROM consult_usage WHERE user_id = ?')
      .get(user) as { count: number } | undefined
  )?.count

const setUsed = (user: string, count: number) =>
  sqlite.db
    .prepare('INSERT INTO consult_usage (user_id, day, count) VALUES (?, ?, ?)')
    .run(user, dayInJapan(Date.now()), count)

it('offers only the AI services whose keys are set', async () => {
  expect(await (await call('GET')).json()).toEqual({
    services: ['claude', 'openai'],
    left: dailyLimits.user,
    limit: dailyLimits.user,
  })
  delete env.ANTHROPIC_API_KEY
  delete env.OPENAI_API_KEY
  expect(await (await call('GET')).json()).toMatchObject({ services: [] })
  const sent = serve(() => claudeSays(['x']))
  expect((await call('POST', question)).status).toBe(503)
  expect(sent).toEqual([])
  expect(used()).toBeUndefined()
})

it('passes the records and the question to Claude, and its answer back', async () => {
  const sent = serve(() => claudeSays(['こん', 'にちは']))
  const response = await call('POST', question)
  expect(response.status).toBe(200)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
  expect(await lines(response)).toEqual([
    { type: 'text', text: 'こん' },
    { type: 'text', text: 'にちは' },
    { type: 'end', how: 'done' },
  ])
  expect(sent).toHaveLength(1)
  expect(sent[0].url).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages/)
  expect(sent[0].headers.get('Authorization')).toBe('Bearer claude-key')
  expect(sent[0].body.messages).toEqual([
    {
      role: 'user',
      content: [
        expect.objectContaining({
          text: '<records>\n2026-12-27: SECRET-MEAL\n</records>',
        }),
        { type: 'text', text: 'SECRET-QUESTION' },
      ],
    },
  ])
  // Who asks is not told.
  expect(JSON.stringify(sent[0].body)).not.toContain('owner')
  expect(used()).toBe(1)
})

it('passes them to OpenAI without having it stored', async () => {
  const sent = serve(() => openAiSays(['はい']))
  const response = await call('POST', { ...question, service: 'openai' })
  expect(await lines(response)).toEqual([
    { type: 'text', text: 'はい' },
    { type: 'end', how: 'done' },
  ])
  expect(sent[0].url).toBe('https://api.openai.com/v1/responses')
  expect(sent[0].headers.get('Authorization')).toBe('Bearer openai-key')
  expect(sent[0].body).toMatchObject({ store: false, stream: true })
  expect(sent[0].body.input[0].content).toContain('SECRET-MEAL')
})

it('tells an answer cut short or declined', async () => {
  serve(() => claudeSays(['長い'], 'max_tokens'))
  expect((await lines(await call('POST', question))).at(-1)).toEqual({
    type: 'end',
    how: 'cut',
  })
  serve(() => claudeSays([], 'refusal'))
  expect(await lines(await call('POST', question))).toEqual([
    { type: 'end', how: 'refused' },
  ])
})

it('ends an answer longer than the next question can carry', async () => {
  serve(() => claudeSays(['あ'.repeat(39_999), 'いう', 'え']))
  const said = (await lines(await call('POST', question))) as {
    type: string
    text?: string
    how?: string
  }[]
  const answer = said.map(({ text }) => text ?? '').join('')
  expect(answer).toBe(`${'あ'.repeat(39_999)}い`)
  expect(said.at(-1)).toEqual({ type: 'end', how: 'cut' })
  // The conversation goes on with it.
  serve(() => claudeSays(['はい']))
  const next = await call('POST', {
    ...question,
    messages: [
      ...question.messages,
      { role: 'assistant', text: answer },
      { role: 'user', text: 'ほかには？' },
    ],
  })
  expect((await lines(next)).at(-1)).toEqual({ type: 'end', how: 'done' })
})

it.each([
  ['error', { error: { code: 'insufficient_quota', message: 'SECRET' } }],
  ['error', { code: 'insufficient_quota', message: 'SECRET' }],
  [
    'response.failed',
    { response: { error: { code: 'insufficient_quota', message: 'SECRET' } } },
  ],
])('logs the code of an OpenAI answer that fails (%s)', async (type, rest) => {
  serve(() => events([{ type, ...rest }]))
  const response = await call('POST', { ...question, service: 'openai' })
  expect(response.status).toBe(502)
  expect(used()).toBe(0)
  expect(JSON.parse(logged.mock.calls[0][0] as string)).toMatchObject({
    event: 'consult_failed',
    service: 'openai',
    code: 'insufficient_quota',
  })
  expect(JSON.stringify(logged.mock.calls)).not.toContain('SECRET')
})

it('does not log a code that is not a plain name', async () => {
  serve(() => events([{ type: 'error', code: 'my SECRET words' }]))
  await call('POST', { ...question, service: 'openai' })
  expect(JSON.parse(logged.mock.calls[0][0] as string)).toMatchObject({
    code: null,
  })
})

it('does not count a question the service did not take, nor log its words', async () => {
  serve(() =>
    Response.json(
      {
        type: 'error',
        error: { type: 'invalid_request_error', message: 'SECRET-QUESTION' },
      },
      { status: 400 },
    ),
  )
  expect((await call('POST', question)).status).toBe(502)
  expect(used()).toBe(0)
  expect(logged).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(logged.mock.calls)).not.toContain('SECRET')
  expect(JSON.stringify(logged.mock.calls)).toContain('400')
})

it('stops at the daily limit of a user, and of everyone', async () => {
  const sent = serve(() => claudeSays(['x']))
  setUsed('owner', dailyLimits.user - 1)
  // Two at once: only one is left.
  const both = await Promise.all([
    call('POST', question),
    call('POST', question),
  ])
  expect(both.map(({ status }) => status).sort()).toEqual([200, 429])
  expect(sent).toHaveLength(1)
  expect(await (await call('GET')).json()).toMatchObject({ left: 0 })

  setUsed('other', dailyLimits.everyone - dailyLimits.user)
  const other = { 'X-Test-User': 'other', 'X-Expected-User': 'other' }
  expect((await call('POST', question, other)).status).toBe(429)
  expect(sent).toHaveLength(1)
})

it('counts the days as in Japan', () => {
  expect(dayInJapan(Date.parse('2026-12-27T14:59:59Z'))).toBe('2026-12-27')
  expect(dayInJapan(Date.parse('2026-12-27T15:00:00Z'))).toBe('2026-12-28')
})

it('refuses anyone else, other pages, and what is not a conversation', async () => {
  const sent = serve(() => claudeSays(['x']))
  const refused = async (body: unknown, headers?: Record<string, string>) =>
    (await call('POST', body, headers)).status
  expect(await refused(question, { 'X-Test-User': '' })).toBe(401)
  expect(await refused(question, { Origin: 'https://evil.example' })).toBe(403)
  expect(await refused(question, { 'X-Expected-User': 'other' })).toBe(409)
  const said = (role: string, text = 'a') => ({ role, text })
  for (const wrong of [
    { ...question, service: 'other' },
    { ...question, records: 'x'.repeat(40_001) },
    { ...question, messages: [] },
    { ...question, messages: [said('user', ' ')] },
    { ...question, messages: [said('user', 'x'.repeat(4_001))] },
    { ...question, messages: [said('assistant')] },
    { ...question, messages: [said('user'), said('assistant')] },
    { ...question, messages: [said('user'), said('user'), said('user')] },
    { ...question, messages: [said('system'), said('user')] },
    { ...question, model: 'another' },
  ])
    expect(await refused(wrong)).toBe(400)
  expect(sent).toEqual([])
  expect(used()).toBeUndefined()
})
