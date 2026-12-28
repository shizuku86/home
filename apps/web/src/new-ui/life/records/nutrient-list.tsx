import {
  basicNutrients,
  nutrientGroups,
  nutrientsIn,
} from '#/lib/food/nutrients'
import type { Nutrient, Nutrients } from '#/lib/food/nutrients'
import { nutrientAmount } from './nutrients-line'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/** 基本, then the groups of the others, each with its nutrients. */
export const nutrientSections = (): { title: string; keys: Nutrient[] }[] => [
  { title: say('meals.nutrients-basic'), keys: basicNutrients },
  ...nutrientGroups.map((group) => ({
    title: say(`nutrient-groups.${group}`),
    keys: nutrientsIn(group),
  })),
]

/**
 * All the nutrients known, in their groups. `note` says more of one, such
 * as that not every food says it.
 */
export function NutrientList({
  total,
  note,
}: {
  total: Nutrients
  note?: (key: Nutrient) => string
}) {
  return nutrientSections().map(({ title, keys }) => {
    const known = keys.filter((key) => total[key] !== undefined)
    return known.length ? (
      <section key={title} aria-label={title}>
        <h3 className="text-n-xs font-bold text-n-muted">{title}</h3>
        <dl className="mt-1 grid gap-x-6 text-n-sm sm:grid-cols-2">
          {known.map((key) => (
            <div
              key={key}
              className="flex justify-between gap-3 border-b border-n-line py-1"
            >
              <dt>{say(`nutrients.${key}`)}</dt>
              <dd className="text-right tabular-nums">
                {nutrientAmount(key, total[key] ?? 0)}
                {note?.(key) && (
                  <span className="block text-n-xs text-n-muted">
                    {note(key)}
                  </span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    ) : null
  })
}
