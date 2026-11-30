import { describe, expect, it } from 'vitest'

import { decodeBookId, encodeBookId } from './book-url-id'

describe('book URL IDs', () => {
  it('uses a stable, URL-safe 22-character representation', () => {
    const id = '12345678-1234-4234-9234-123456789abc'
    expect(encodeBookId(id)).toBe('EjRWeBI0QjSSNBI0VniavA')
    expect(decodeBookId('EjRWeBI0QjSSNBI0VniavA')).toBe(id)
  })

  it('preserves every bit of generated UUIDs', () => {
    for (let index = 0; index < 1000; index++) {
      const id = crypto.randomUUID()
      const short = encodeBookId(id)
      expect(short).toMatch(/^[A-Za-z0-9_-]{22}$/)
      expect(decodeBookId(short)).toBe(id)
    }
  })

  it.each([
    '12345678-1234-4234-9234-123456789abc',
    'editable-book',
    '',
    'not-a-real-book',
    'AAAAAAAAAAAAAAAAAAAAAA',
    'EjRWeBI0QjSSNBI0VniavB',
    'EjRWeBI0QjSSNBI0VniavA==',
    '/'.repeat(22),
  ])('preserves legacy IDs and unrecognized input: %s', (value) => {
    expect(decodeBookId(value)).toBe(value)
  })

  it('leaves non-UUID IDs unchanged when linking', () => {
    expect(encodeBookId('editable-book')).toBe('editable-book')
  })
})
