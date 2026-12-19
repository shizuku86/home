import { describe, expect, it } from 'vitest'

import { handoffOf } from './handoff'

describe('the paths other Workers answer', () => {
  it('hands /api and below to the API', () => {
    expect(handoffOf('/api')).toBe('API')
    expect(handoffOf('/api/auth/get-session')).toBe('API')
    expect(handoffOf('/api/v1/spaces/items')).toBe('API')
  })

  it('hands /admin to the admin site', () => {
    expect(handoffOf('/admin')).toBe('ADMIN')
    expect(handoffOf('/admin/other')).toBeUndefined()
  })

  it('keeps the pages, even with a similar name', () => {
    expect(handoffOf('/')).toBeUndefined()
    expect(handoffOf('/apis')).toBeUndefined()
    expect(handoffOf('/administration')).toBeUndefined()
    expect(handoffOf('/library/api')).toBeUndefined()
  })
})
