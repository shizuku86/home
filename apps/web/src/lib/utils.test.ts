import { describe, expect, it } from 'vitest'

import { cn } from './utils'

describe('cn', () => {
  it('keeps a new UI text size beside a colour', () => {
    expect(cn('text-n-3xl text-n-muted')).toBe('text-n-3xl text-n-muted')
  })

  it('lets a later text size win', () => {
    expect(cn('text-sm', 'text-n-xl')).toBe('text-n-xl')
    expect(cn('text-n-xs', 'text-n-lg')).toBe('text-n-lg')
  })
})
