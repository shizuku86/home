import { describe, expect, it, vi } from 'vitest'

import { answered, unavailable } from './answered'

describe('answered', () => {
  it('passes the answer through, and turns a failure into 503', async () => {
    expect(await answered(async () => ({ status: 201, json: 1 }))).toEqual({
      status: 201,
      json: 1,
    })
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(
      await answered(async () => {
        throw new Error('request failed (500)')
      }),
    ).toBe(unavailable)
    error.mockRestore()
  })
})
