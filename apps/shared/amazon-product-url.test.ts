import { describe, expect, it } from 'vitest'

import { normalizeAmazonProductUrl } from './amazon-product-url'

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
