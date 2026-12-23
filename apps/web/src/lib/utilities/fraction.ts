/**
 * An exact number for the calculator, so 0.1 + 0.2 is 0.3 and 1 ÷ 3 × 3
 * is 1: a whole number over another (`d` above zero), in lowest terms.
 */
export interface Fraction {
  n: bigint
  d: bigint
}

export type CalcFailure = 'zero' | 'large' | 'incomplete'

/** Why something could not be worked out. */
export class CalcError extends Error {
  constructor(readonly failure: CalcFailure) {
    super(failure)
  }
}

/** Beyond this a number is refused, so squaring over and over cannot hang the page. */
const limit = 10n ** 400n
const abs = (n: bigint) => (n < 0n ? -n : n)

export function fraction(n: bigint, d = 1n): Fraction {
  if (d === 0n) throw new CalcError('zero')
  let [a, b] = [abs(n), abs(d)]
  while (b) [a, b] = [b, a % b]
  const sign = d < 0n ? -1n : 1n
  const result = { n: (sign * n) / a, d: abs(d) / a }
  if (abs(result.n) > limit || result.d > limit) throw new CalcError('large')
  return result
}

export const add = (a: Fraction, b: Fraction) =>
  fraction(a.n * b.d + b.n * a.d, a.d * b.d)
export const negate = (a: Fraction): Fraction => ({ n: -a.n, d: a.d })
export const multiply = (a: Fraction, b: Fraction) =>
  fraction(a.n * b.n, a.d * b.d)
export const divide = (a: Fraction, b: Fraction) =>
  fraction(a.n * b.d, a.d * b.n)

/** `12`, `12.`, `0.5`. */
export function parseFraction(text: string): Fraction {
  const [whole, decimals = ''] = text.split('.')
  return fraction(BigInt(whole + decimals), 10n ** BigInt(decimals.length))
}

/** 1234567.5 → 1,234,567.5 */
export const grouped = (text: string) =>
  text.replace(/^\d+/, (whole) => whole.replace(/\B(?=(\d{3})+$)/g, ','))

const trimZeros = (text: string) => text.replace(/\.?0+$/, '')

/** A whole number of `10^-places`, written out. */
function decimal(units: bigint, places: number) {
  if (!places) return units.toString()
  const digits = units.toString().padStart(places + 1, '0')
  return trimZeros(`${digits.slice(0, -places)}.${digits.slice(-places)}`)
}

/** n / d for both above zero, to the nearest whole number. */
const rounded = (n: bigint, d: bigint) => (2n * n + d) / (2n * d)

/** 1.5e-9 or 1.234567891e20: ten digits at most. */
function scientific(n: bigint, d: bigint) {
  let exponent = n.toString().length - d.toString().length
  const scaled = (e: number) =>
    e <= 9
      ? rounded(n * 10n ** BigInt(9 - e), d)
      : rounded(n, d * 10n ** BigInt(e - 9))
  if (scaled(exponent) < 10n ** 9n) exponent -= 1
  let digits = scaled(exponent)
  if (digits >= 10n ** 10n) {
    exponent += 1
    digits = scaled(exponent)
  }
  return `${decimal(digits, 9)}e${exponent}`
}

/**
 * As the calculator shows it: up to 15 digits, 12 of them decimals, with
 * commas; too large or too small for that, as 1.5e20.
 */
export function formatFraction({ n, d }: Fraction) {
  const size = abs(n)
  const sign = n < 0n ? '−' : ''
  const whole = size / d
  if (whole >= 10n ** 15n) return sign + scientific(size, d)
  const places = Math.min(12, 15 - whole.toString().length)
  const units = rounded(size * 10n ** BigInt(places), d)
  // So small that rounding would drop most of it.
  if (
    n !== 0n &&
    size * 10n ** 6n < d &&
    units * d !== size * 10n ** BigInt(places)
  )
    return sign + scientific(size, d)
  return sign + grouped(decimal(units, places))
}
