import {
  basicNutrients,
  nutrientKeys,
  nutrientUnits,
} from '#/lib/food/nutrients'
import type { Nutrient, Nutrients } from '#/lib/food/nutrients'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/** 90kcal: an amount of a nutrient with its unit. */
export const nutrientAmount = (key: Nutrient, amount: number) =>
  `${amount.toLocaleString('ja-JP', { maximumFractionDigits: 3 })}${nutrientUnits[key]}`

/**
 * エネルギー 90kcal、カフェイン 40mg、ほか 30 種類: the basic ones known, and
 * how many more there are; with no basic one, the first of the others.
 */
export function nutrientsLine(nutrients: Nutrients) {
  const known = nutrientKeys.filter((key) => nutrients[key] !== undefined)
  const basic = known.filter((key) => basicNutrients.includes(key))
  const shown = basic.length ? basic : known.slice(0, 5)
  return [
    ...shown.map(
      (key) =>
        `${say(`nutrients.${key}`)} ${nutrientAmount(key, nutrients[key] ?? 0)}`,
    ),
    ...(known.length > shown.length
      ? [say('foods.nutrients-others', { count: known.length - shown.length })]
      : []),
  ].join('、')
}
