import { describe, expect, it } from 'vitest'

import { largerGoogleCover } from './google-cover'

describe('largerGoogleCover', () => {
  it('asks Google Books for a larger cover once', () => {
    const url =
      'https://books.google.com/books/content?id=x&printsec=frontcover&img=1&zoom=1&source=gbs_api'
    expect(largerGoogleCover(url)).toBe(`${url}&fife=w800`)
    expect(largerGoogleCover(`${url}&fife=w800`)).toBe(`${url}&fife=w800`)
    expect(largerGoogleCover('https://cover.openbd.jp/1.jpg')).toBe(
      'https://cover.openbd.jp/1.jpg',
    )
  })
})
