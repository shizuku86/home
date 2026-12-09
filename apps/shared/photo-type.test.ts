import { describe, expect, it } from 'vitest'

import { isPhotoType, sniffPhotoType } from './photo-type'

const bytes = (...values: number[]) => new Uint8Array(values)
const text = (value: string) => new TextEncoder().encode(value)

describe('sniffPhotoType', () => {
  it('tells JPEG, PNG and WebP from their first bytes', () => {
    expect(sniffPhotoType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg')
    expect(
      sniffPhotoType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0)),
    ).toBe('image/png')
    expect(sniffPhotoType(text('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp')
  })

  it('refuses anything else, whatever it claims to be', () => {
    expect(
      sniffPhotoType(text('<svg xmlns="http://www.w3.org/2000/svg">')),
    ).toBeNull()
    expect(sniffPhotoType(text('<!doctype html>'))).toBeNull()
    expect(sniffPhotoType(text('RIFF\0\0\0\0WAVE'))).toBeNull()
    expect(sniffPhotoType(bytes())).toBeNull()
  })
})

describe('isPhotoType', () => {
  it('names only the three image types', () => {
    expect(isPhotoType('image/webp')).toBe(true)
    expect(isPhotoType('image/svg+xml')).toBe(false)
    expect(isPhotoType(undefined)).toBe(false)
  })
})
