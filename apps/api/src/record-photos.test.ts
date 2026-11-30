import { beforeEach, describe, expect, it, vi } from 'vitest'

import app from './index'
import { maxPhotoBytes, sniffPhotoType } from './record-photos'

const { session } = vi.hoisted(() => ({ session: vi.fn() }))
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: session } }),
}))

const png = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
])
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])
const webp = new TextEncoder().encode('RIFF\u0000\u0000\u0000\u0000WEBPVP8 ')
const svg = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg"/>',
)

/** A fake D1 and R2: records owned by `owner`, photos kept in memory. */
function bindings(
  photoCount = 0,
  options: { insertChanges?: number; failDelete?: boolean } = {},
) {
  const objects = new Map<string, Uint8Array>()
  const rows: Record<string, unknown>[] = []
  const statement = (sql: string) => {
    let values: unknown[] = []
    const self = {
      bind: (...args: unknown[]) => {
        values = args
        return self
      },
      first: async () => {
        if (sql.includes('FROM meal_record'))
          return values[1] === 'owner' && values[0] === 'r1'
            ? { id: 'r1' }
            : null
        if (sql.includes('COUNT(*)')) return { count: photoCount }
        if (sql.includes('FROM record_photo')) {
          const row = rows.find(
            (item) => item.id === values[0] && item.user_id === values[1],
          )
          return row ?? null
        }
        return null
      },
      all: async () => ({ results: [] }),
      run: async () => {
        if (sql.trimStart().startsWith('INSERT INTO record_photo')) {
          if (options.insertChanges === 0) return { meta: { changes: 0 } }
          const [id, userId, kind, recordId, key, type] = values
          rows.push({
            id,
            user_id: userId,
            record_kind: kind,
            record_id: recordId,
            object_key: key,
            content_type: type,
          })
        }
        if (sql.startsWith('DELETE FROM record_photo'))
          rows.splice(
            rows.findIndex((item) => item.id === values[0]),
            1,
          )
        return { meta: { changes: 1 } }
      },
    }
    return self
  }
  const db = {
    prepare: statement,
    batch: async (statements: { run: () => Promise<unknown> }[]) =>
      Promise.all(statements.map((item) => item.run())),
  }
  const media = {
    put: async (key: string, value: Uint8Array) => {
      objects.set(key, value)
    },
    get: async (key: string) => {
      const value = objects.get(key)
      return value ? { body: value } : null
    },
    delete: async (key: string) => {
      if (options.failDelete) throw new Error('R2 failed')
      objects.delete(key)
    },
  }
  return {
    objects,
    rows,
    env: { DB: db, MEDIA: media, API_ORIGIN: 'https://api.example.test' },
  }
}

const upload = (
  env: object,
  body: Uint8Array,
  type = 'image/png',
  origin: string | null = 'https://home.shizuku86.com',
) =>
  app.request(
    '/api/v1/meals/r1/photos',
    {
      method: 'POST',
      headers: {
        'Content-Type': type,
        ...(origin ? { Origin: origin } : {}),
      },
      body,
    },
    env,
  )

beforeEach(() => {
  session.mockResolvedValue({ user: { id: 'owner' } })
})

describe('sniffPhotoType', () => {
  it('knows JPEG, PNG and WebP by their bytes, and nothing else', () => {
    expect(sniffPhotoType(jpeg)).toBe('image/jpeg')
    expect(sniffPhotoType(png)).toBe('image/png')
    expect(sniffPhotoType(webp)).toBe('image/webp')
    expect(sniffPhotoType(svg)).toBeNull()
  })
})

describe('meal photos', () => {
  it('keeps a photo in the private bucket and lists its row', async () => {
    const { env, objects, rows } = bindings()
    const response = await upload(env, png)
    expect(response.status).toBe(201)
    const body: { id: string; url: string } = await response.json()
    expect(body.url).toBe(`https://api.example.test/api/v1/photos/${body.id}`)
    expect([...objects.keys()]).toEqual([`photos/owner/${body.id}`])
    expect(rows[0]).toMatchObject({
      user_id: 'owner',
      record_kind: 'meal',
      record_id: 'r1',
      content_type: 'image/png',
    })
  })

  it('refuses what is not a photo, whatever it says it is', async () => {
    const { env, objects } = bindings()
    expect((await upload(env, svg, 'image/png')).status).toBe(415)
    expect(objects.size).toBe(0)
  })

  it('refuses a photo too large, too many photos, and others’ records', async () => {
    const large = bindings()
    expect(
      (await upload(large.env, new Uint8Array(maxPhotoBytes + 1))).status,
    ).toBe(413)

    const full = bindings(6)
    expect((await upload(full.env, png)).status).toBe(409)

    const other = bindings()
    session.mockResolvedValue({ user: { id: 'friend' } })
    expect((await upload(other.env, png)).status).toBe(404)
    expect(other.objects.size).toBe(0)
  })

  it('shows a photo to its owner only, for the web app on this site', async () => {
    const { env } = bindings()
    const { id }: { id: string } = await (await upload(env, jpeg)).json()

    const shown = await app.request(`/api/v1/photos/${id}`, {}, env)
    expect(shown.status).toBe(200)
    expect(shown.headers.get('Content-Type')).toBe(
      'image/png'.replace('png', 'jpeg'),
    )
    expect(shown.headers.get('Cache-Control')).toBe(
      'private, max-age=31536000, immutable',
    )
    expect(shown.headers.get('Cross-Origin-Resource-Policy')).toBe('same-site')
    expect(shown.headers.get('X-Content-Type-Options')).toBe('nosniff')

    session.mockResolvedValue({ user: { id: 'friend' } })
    expect((await app.request(`/api/v1/photos/${id}`, {}, env)).status).toBe(
      404,
    )
    session.mockResolvedValue(null)
    expect((await app.request(`/api/v1/photos/${id}`, {}, env)).status).toBe(
      401,
    )
  })

  it('removes the image along with its row', async () => {
    const { env, objects, rows } = bindings()
    const { id }: { id: string } = await (await upload(env, png)).json()
    const response = await app.request(
      `/api/v1/meals/r1/photos/${id}`,
      { method: 'DELETE', headers: { Origin: 'https://home.shizuku86.com' } },
      env,
    )
    expect(response.status).toBe(204)
    expect(objects.size).toBe(0)
    expect(rows).toEqual([])
  })

  it('takes photos from the web app only', async () => {
    const { env, objects } = bindings()
    expect((await upload(env, png, 'image/png', null)).status).toBe(403)
    expect(
      (await upload(env, png, 'image/png', 'https://evil.example')).status,
    ).toBe(403)
    expect(objects.size).toBe(0)
  })

  it('never keeps a seventh photo sent at the same time as a sixth', async () => {
    // The count said there was room, but the insert found none.
    const { env, objects, rows } = bindings(5, { insertChanges: 0 })
    expect((await upload(env, png)).status).toBe(409)
    expect(objects.size).toBe(0)
    expect(rows).toEqual([])
  })

  it('keeps the row when the image cannot be removed, to try again', async () => {
    const { env, rows } = bindings(0, {})
    const { id }: { id: string } = await (await upload(env, png)).json()
    const failing = bindings(0, { failDelete: true })
    failing.rows.push(...rows)
    const response = await app.request(
      `/api/v1/meals/r1/photos/${id}`,
      { method: 'DELETE', headers: { Origin: 'https://home.shizuku86.com' } },
      failing.env,
    )
    expect(response.status).toBe(500)
    expect(failing.rows).toHaveLength(1)
  })

  it('keeps every other API response to this origin', async () => {
    const response = await app.request('/api/v1/health')
    expect(response.headers.get('Cross-Origin-Resource-Policy')).toBe(
      'same-origin',
    )
  })
})
