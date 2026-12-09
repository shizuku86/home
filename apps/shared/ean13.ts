// EAN-13, the barcode of books (ISBN-13), their price codes and magazines:
// 12 digits and a check digit, weighted 1 and 3 in turn.

/** The check digit of the first 12 digits of an EAN-13. */
export function ean13CheckDigit(first12: string): number {
  const sum = [...first12].reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1),
    0,
  )
  return (10 - (sum % 10)) % 10
}

/** Whether `value` is 13 digits ending in their check digit. */
export function hasEan13CheckDigit(value: string): boolean {
  return (
    /^\d{13}$/.test(value) &&
    ean13CheckDigit(value.slice(0, 12)) === Number(value[12])
  )
}

/** The ISBN-13, hyphens and spaces taken out; null unless its check digit holds. */
export function normalizeIsbn(value?: string | null): string | null {
  if (!value) return null
  const normalized = value.replace(/[-\s]/g, '')
  return hasEan13CheckDigit(normalized) ? normalized : null
}
