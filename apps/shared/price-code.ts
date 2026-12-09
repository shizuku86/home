import { hasEan13CheckDigit } from './ean13'

/**
 * The second barcode of Japanese books: `19F` + 4-digit C-code + 5-digit price
 * + EAN check digit. The flag `192` (from April 1997) carries the price before
 * tax; `191` (earlier, under the 3% inclusive consumption tax) carries the
 * printed list price, which may include tax.
 */
export interface PriceCode {
  priceCode: string
  cCode: string
  /** The five-digit price as printed. */
  price: number
  /** True only for `192`: the price is the price before tax. */
  priceExcludesTax: boolean
}

/** Shape check for routing a scanned barcode (no check digit). */
export function looksLikePriceCode(value: string) {
  return /^19[12]\d{10}$/.test(value)
}

export function parsePriceCode(value?: string | null): PriceCode | null {
  if (!value) return null
  const normalized = value.replace(/[-\s]/g, '')
  if (!looksLikePriceCode(normalized)) return null
  if (!hasEan13CheckDigit(normalized)) return null
  return {
    priceCode: normalized,
    cCode: normalized.slice(3, 7),
    price: Number(normalized.slice(7, 12)),
    priceExcludesTax: normalized.startsWith('192'),
  }
}
