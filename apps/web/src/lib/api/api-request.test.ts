import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from './api-error'
import { apiFetch } from './api-fetch'
import { apiJson, apiRequest } from './api-request'

const sent = () => {
  const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit]
  return { url, init, headers: init.headers as Record<string, string> }
}

const answer = (status: number, json: unknown = {}) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(json, { status })),
  )

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('apiFetch', () => {
  it('sends with the session, no store, and names the user and persona', async () => {
    answer(200)
    await apiFetch('/follows/people', {
      method: 'PUT',
      user: 'u1',
      persona: 'p1',
      json: { a: 1 },
    })
    const { url, init, headers } = sent()
    expect(url).toMatch(/\/api\/v1\/follows\/people$/)
    expect(init.method).toBe('PUT')
    expect(init.credentials).toBe('include')
    expect(init.cache).toBe('no-store')
    expect(headers).toEqual({
      'X-Expected-User': 'u1',
      'X-Persona': 'p1',
      'Content-Type': 'application/json',
    })
    expect(init.body).toBe('{"a":1}')
  })

  it('sends a read with no body and no type', async () => {
    answer(200)
    await apiFetch('/keys/me')
    const { init, headers } = sent()
    expect(init.method).toBe('GET')
    expect(init.body).toBeUndefined()
    expect(headers).toEqual({})
  })

  it('sends bytes with the given type, and a Blob with its own', async () => {
    answer(200)
    await apiFetch('/blobs/x', {
      method: 'PUT',
      body: new Uint8Array([1]),
      contentType: 'application/octet-stream',
    })
    expect(sent().headers['Content-Type']).toBe('application/octet-stream')
    answer(200)
    await apiFetch('/profiles/me/icon', {
      method: 'PUT',
      body: new Blob(['x'], { type: 'image/png' }),
    })
    expect(sent().headers['Content-Type']).toBe('image/png')
  })
})

describe('apiRequest', () => {
  const failure = { messages: { 409: 'changed' }, fallback: 'failed' }

  it('returns the answer when it is accepted', async () => {
    answer(200, { ok: true })
    expect(await apiJson('/x', {}, failure)).toEqual({ ok: true })
  })

  it('says a refusal by its status, or the fallback', async () => {
    answer(409)
    await expect(apiRequest('/x', {}, failure)).rejects.toEqual(
      new ApiError('changed', 409),
    )
    answer(500)
    const error = await apiRequest('/x', {}, failure).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ message: 'failed', status: 500 })
  })

  it('throws the caller’s own error when it gives one', async () => {
    class Own extends Error {}
    answer(403)
    await expect(
      apiRequest('/x', {}, { ...failure, error: (m) => new Own(m) }),
    ).rejects.toBeInstanceOf(Own)
  })
})
