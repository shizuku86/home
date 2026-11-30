import { describe, expect, it } from 'vitest'

import app from './index'
import { normalizeIsbn, parseJapaneseBookPriceCode } from './books'
import { parseGoogleBooks, parseOpenBd } from './book-lookup'

describe('health endpoint', () => {
  it('reports that the API is available', async () => {
    const response = await app.request('/api/v1/health')

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ status: 'ok' })
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('x-frame-options')).toBe('SAMEORIGIN')
  })
})

describe('API documents', () => {
  it('serves the OpenAPI document and a Swagger UI for it', async () => {
    const spec = await app.request('/api/v1/openapi.json')
    expect(spec.status).toBe(200)
    const document: { paths: Record<string, unknown> } = await spec.json()
    expect(Object.keys(document.paths)).toContain('/api/v1/books')

    const docs = await app.request('/api/v1/docs')
    expect(docs.status).toBe(200)
    const html = await docs.text()
    expect(html).toContain('SwaggerUIBundle')
    expect(html).toContain('/api/v1/openapi.json')
  })
})

describe('ISBN normalization', () => {
  it('accepts a valid ISBN-13 with separators', () => {
    expect(normalizeIsbn('978-4-10-101001-4')).toBe('9784101010014')
  })

  it('rejects an invalid check digit and ISBN-10', () => {
    expect(normalizeIsbn('9784101010015')).toBeNull()
    expect(normalizeIsbn('410101001X')).toBeNull()
  })
})

describe('Japanese book price code', () => {
  it('extracts the C-code and list price before tax', () => {
    // 192 + C0093 + 00650 + EAN check digit
    expect(parseJapaneseBookPriceCode('1920093006507')).toEqual({
      priceCode: '1920093006507',
      cCode: '0093',
      listPriceExTax: 650,
    })
  })

  it('accepts the older 191 flag without treating its price as pre-tax', () => {
    // 191 + C0093 + 00650 + EAN check digit (prices before April 1997)
    expect(parseJapaneseBookPriceCode('1910093006508')).toEqual({
      priceCode: '1910093006508',
      cCode: '0093',
      listPriceExTax: null,
    })
  })

  it('rejects a non-price barcode and an invalid check digit', () => {
    expect(parseJapaneseBookPriceCode('9784101010014')).toBeNull()
    expect(parseJapaneseBookPriceCode('1920093006506')).toBeNull()
  })
})

describe('book metadata parsing', () => {
  it('maps openBD metadata', () => {
    const result = parseOpenBd(
      [
        {
          summary: {
            title: 'こころ',
            author: '夏目漱石',
            publisher: '新潮社',
            pubdate: '200401',
            cover: 'https://example.com/cover.jpg',
          },
          onix: {},
        },
      ],
      '9784101010014',
    )
    expect(result).toMatchObject({
      title: 'こころ',
      authors: [{ name: '夏目漱石', role: '著者' }],
      source: 'openbd',
    })
  })

  it('maps Google Books metadata and upgrades cover URLs to HTTPS', () => {
    const result = parseGoogleBooks(
      {
        items: [
          {
            id: 'volume-id',
            volumeInfo: {
              title: 'Example',
              industryIdentifiers: [
                { type: 'ISBN_13', identifier: '9784101010014' },
              ],
              authors: ['Author'],
              imageLinks: { thumbnail: 'http://example.com/cover.jpg' },
            },
          },
        ],
      },
      '9784101010014',
    )
    expect(result).toMatchObject({
      coverImageUrl: 'https://example.com/cover.jpg',
      sourceId: 'volume-id',
    })
  })
})

describe('authentication protection', () => {
  it('returns 400 for an invalid library registration payload', async () => {
    const response = await app.request('/api/v1/books', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://home.shizuku86.com',
      },
      body: JSON.stringify({ title: 'Missing ISBN' }),
    })

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({ error: 'Invalid request' })
  })

  it('preserves a bad request response for malformed JSON', async () => {
    const response = await app.request('/api/v1/books', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://home.shizuku86.com',
      },
      body: '{not-json',
    })

    expect(response.status).toBe(400)
  })

  it('rejects requests from an untrusted browser origin', async () => {
    const response = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { Origin: 'https://example.com' },
    })

    expect(response.status).toBe(403)
  })

  it('rejects library mutations from an untrusted browser origin', async () => {
    const response = await app.request('/api/v1/books', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://example.com',
      },
      body: JSON.stringify({ title: 'Example' }),
    })

    expect(response.status).toBe(403)
  })

  it('returns 429 when the Cloudflare limiter rejects a mutation', async () => {
    const response = await app.request(
      '/api/auth/sign-in/email',
      {
        method: 'POST',
        headers: { Origin: 'https://home.shizuku86.com' },
      },
      {
        AUTH_RATE_LIMITER: {
          limit: async () => ({ success: false }),
        },
      },
    )

    expect(response.status).toBe(429)
    expect(response.headers.get('retry-after')).toBe('60')
  })
})
