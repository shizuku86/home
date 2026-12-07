import { parsePriceCode } from '../../../../shared/price-code'

export function normalizeIsbn(value?: string | null) {
  if (!value) return null
  const normalized = value.replace(/[-\s]/g, '').toUpperCase()
  if (!/^\d{13}$/.test(normalized)) return null
  const expected = Number(normalized[12])
  const sum = normalized
    .slice(0, 12)
    .split('')
    .reduce(
      (total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1),
      0,
    )
  return (10 - (sum % 10)) % 10 === expected ? normalized : null
}

/** As the API: only a `192` price code gives the price before tax. */
export function priceFields(value?: string | null) {
  const parsed = parsePriceCode(value)
  if (!parsed) return null
  return {
    priceCode: parsed.priceCode,
    cCode: parsed.cCode,
    listPriceExTax: parsed.priceExcludesTax ? parsed.price : null,
  }
}
