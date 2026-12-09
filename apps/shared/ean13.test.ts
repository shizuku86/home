import { describe, expect, it } from 'vitest'

import { ean13CheckDigit, hasEan13CheckDigit, normalizeIsbn } from './ean13'

describe('EAN-13', () => {
  it('computes the check digit', () => {
    expect(ean13CheckDigit('978410101001')).toBe(4)
    expect(ean13CheckDigit('491209970261')).toBe(0)
    expect(ean13CheckDigit('192017900460')).toBe(1)
  })

  it('checks 13 digits only', () => {
    expect(hasEan13CheckDigit('9784101010014')).toBe(true)
    expect(hasEan13CheckDigit('9784101010015')).toBe(false)
    expect(hasEan13CheckDigit('978410101001')).toBe(false)
    expect(hasEan13CheckDigit('978410101001X')).toBe(false)
  })
})

describe('normalizeIsbn', () => {
  it('takes hyphens and spaces, and checks the check digit', () => {
    expect(normalizeIsbn('978-4-10-101001-4')).toBe('9784101010014')
    expect(normalizeIsbn(' 978 4101010014')).toBe('9784101010014')
    expect(normalizeIsbn('9784101010015')).toBeNull()
    expect(normalizeIsbn('410101001X')).toBeNull()
    expect(normalizeIsbn(undefined)).toBeNull()
    expect(normalizeIsbn(null)).toBeNull()
  })
})
