import { parsePriceCode } from '../../../../shared/price-code'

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
