// The nutrients a いつもの food or drink may say it has (docs/meals-api.md),
// for as much of it as is usually eaten. Each may be left out: not known,
// which is not 0. A meal's copy has them as eaten, so that a day's can be
// added up from its meals.

import {
  basicUnits,
  groupedUnits,
  nutrientUnits,
} from '../../../../shared/nutrient-units'

export { nutrientUnits }

export type Nutrient = keyof typeof nutrientUnits
export type Nutrients = Partial<Record<Nutrient, number>>

export type NutrientGroup = keyof typeof groupedUnits

export const nutrientKeys = Object.keys(nutrientUnits) as Nutrient[]
export const basicNutrients = Object.keys(basicUnits) as Nutrient[]
export const nutrientGroups = Object.keys(groupedUnits) as NutrientGroup[]

/** The nutrients of a group, but for those always asked for. */
export const nutrientsIn = (group: NutrientGroup) =>
  Object.keys(groupedUnits[group]) as Nutrient[]

/**
 * A name as it is searched: タンパク質 also by たんぱく, α-リノレン酸 also
 * without its hyphen.
 */
export const searchedAs = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-\u2010]/g, '')
    .replace(/[\u3041-\u3096]/g, (kana) =>
      String.fromCharCode(kana.charCodeAt(0) + 0x60),
    )

export const nutrientLimit = 100_000

/** An amount of a nutrient: 0 or more, at most 3 places after the point. */
export const isNutrientAmount = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= nutrientLimit &&
  Math.abs(Math.round(value * 1000) - value * 1000) < 1e-6

/**
 * The nutrients given, checked: unknown names are dropped, and those not
 * known (null) are left out. Undefined when any is not keepable.
 */
export function nutrientsOf(input: unknown): Nutrients | undefined {
  if (input === undefined || input === null) return {}
  if (typeof input !== 'object' || Array.isArray(input)) return undefined
  const given = input as Record<string, unknown>
  const out: Nutrients = {}
  for (const key of nutrientKeys) {
    const value = given[key] ?? null
    if (value === null) continue
    if (!isNutrientAmount(value)) return undefined
    out[key] = value
  }
  return out
}

/** The same nutrients in `ratio` times as much. */
export function scaledNutrients(nutrients: Nutrients, ratio: number) {
  const out: Nutrients = {}
  for (const key of nutrientKeys) {
    const value = nutrients[key]
    if (value !== undefined) out[key] = Math.round(value * ratio * 1000) / 1000
  }
  return out
}
