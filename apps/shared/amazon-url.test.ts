import { describe, expect, it } from 'vitest'

import {
  amazonCoverUrl,
  amazonLinkState,
  amazonProductUrlFromIsbn,
  isbn13ToIsbn10,
  normalizeAmazonProductUrl,
} from './amazon-url'

describe('normalizeAmazonProductUrl', () => {
  it.each([
    'https://www.amazon.co.jp/dp/B012345678/',
    'https://www.amazon.co.jp/商品名/dp/B012345678/ref=sr_1_1?tag=example&ref=test#details',
    'http://amazon.co.jp/gp/product/b012345678/ref=test?psc=1',
    'https://m.amazon.co.jp/gp/aw/d/B012345678?ref=test',
    'https://www.amazon.co.jp/exec/obidos/ASIN/4101010013/ref=test',
  ])('normalizes %s', (value) => {
    const id = value.includes('4101010013') ? '4101010013' : 'B012345678'
    expect(normalizeAmazonProductUrl(value)).toBe(
      `https://www.amazon.co.jp/dp/${id}/`,
    )
  })

  it.each([
    '',
    'invalid URL',
    'https://www.amazon.co.jp/s?k=9784101010014',
    'https://www.amazon.co.jp/dp/B01234567',
    'https://www.amazon.co.jp/dp/B0123456789',
    'https://www.amazon.co.jp/dp/B012345678-extra',
    'https://www.amazon.co.jp.evil.example/dp/B012345678',
    'https://example.com/dp/B012345678',
    'https://www.amazon.com/dp/B012345678',
    'ftp://www.amazon.co.jp/dp/B012345678',
  ])('preserves unrecognized input %s', (value) => {
    expect(normalizeAmazonProductUrl(value)).toBe(value)
  })
})

describe('Amazon URLs from ISBN', () => {
  it.each([
    ['9784101010014', '4101010013'],
    ['9784297127831', '4297127830'],
    ['9780306406157', '0306406152'],
    ['9781566199094', '1566199093'],
    ['9780804429573', '080442957X'],
  ])('%s → ISBN-10 %s', (isbn13, isbn10) => {
    expect(isbn13ToIsbn10(isbn13)).toBe(isbn10)
    expect(amazonProductUrlFromIsbn(isbn13)).toBe(
      `https://www.amazon.co.jp/dp/${isbn10}/`,
    )
  })

  it('has no ISBN-10 for 979 prefixes', () => {
    expect(isbn13ToIsbn10('9791234567896')).toBeNull()
    expect(amazonProductUrlFromIsbn('9791234567896')).toBeNull()
  })
})

describe('amazonCoverUrl', () => {
  it('builds Amazon covers from 978 ISBNs only', () => {
    expect(amazonCoverUrl('9784088844152')).toBe(
      'https://images-na.ssl-images-amazon.com/images/P/4088844157.09.LZZZZZZZ.jpg',
    )
    expect(amazonCoverUrl('9791234567896')).toBeNull()
    expect(amazonCoverUrl(null)).toBeNull()
  })
})

describe('amazonLinkState', () => {
  it("tells the ISBN's own page from another product's", () => {
    const isbn = '9784088850764'
    expect(
      amazonLinkState(isbn, 'https://www.amazon.co.jp/dp/4088850769/'),
    ).toBe('isbn')
    // BORUTO 8's Kindle edition.
    expect(
      amazonLinkState(isbn, 'https://www.amazon.co.jp/dp/B0GLL2LF5D/'),
    ).toBe('other')
    expect(amazonLinkState(isbn, null)).toBe('none')
    expect(
      amazonLinkState(null, 'https://www.amazon.co.jp/dp/4088850769/'),
    ).toBe('other')
  })
})
