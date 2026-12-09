import { ean13CheckDigit } from '../../apps/shared/ean13'

/** A valid ISBN-13 from its first 12 digits (the check digit added). */
export function isbn(first12: string) {
  return `${first12}${ean13CheckDigit(first12)}`
}
