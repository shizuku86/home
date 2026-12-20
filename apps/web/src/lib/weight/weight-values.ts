/** The lightest and heaviest weights taken, in kilograms. */
export const LIGHTEST = 1
export const HEAVIEST = 500

/** A day as `2026-12-18` that is a real date, or undefined. */
export function dayOf(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return undefined
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
    ? value
    : undefined
}

/**
 * Kilograms rounded to two decimal places. Rounded through 12 significant
 * digits first, so `62.345` (`6234.4999…` once multiplied) rounds up.
 */
export const roundKg = (kg: number) =>
  Math.round(Number((kg * 100).toPrecision(12))) / 100

/** Kilograms rounded to two decimal places, or undefined out of range. */
export function kgOf(value: unknown): number | undefined {
  const kg = typeof value === 'string' && value.trim() ? Number(value) : value
  if (typeof kg !== 'number' || !Number.isFinite(kg)) return undefined
  const rounded = roundKg(kg)
  return rounded >= LIGHTEST && rounded <= HEAVIEST ? rounded : undefined
}

/** `62.40 kg`. */
export const kgText = (kg: number) => `${kg.toFixed(2)} kg`
