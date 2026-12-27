import { useState } from 'react'

import {
  basicNutrients,
  isNutrientAmount,
  nutrientGroups,
  nutrientKeys,
  nutrientUnits,
  nutrientsIn,
  searchedAs,
} from '#/lib/food/nutrients'
import type { Nutrient, NutrientGroup } from '#/lib/food/nutrients'
import { cn } from '#/lib/utils'
import { CheckChip } from '../../check-chip'
import { newFieldLook } from '../../new-field-look'
import { NumberField, labelLook } from './number-field'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/** Whether what is typed for a nutrient cannot be kept (nothing can). */
export const wrongNutrient = (text: string) =>
  text.trim() !== '' && !isNutrientAmount(Number(text.trim()))

const others = nutrientKeys.filter((key) => !basicNutrients.includes(key))

/**
 * 栄養素: the basic ones always have a field. The rest, some 160, are
 * chosen by a checkbox, from a group or by searching all of them. The
 * fields of those chosen come under the checkboxes, so that choosing one
 * moves none of what is pressed.
 */
export function NutrientFields({
  values,
  onChange,
  chosen,
  onChoose,
}: {
  values: Partial<Record<Nutrient, string>>
  onChange: (key: Nutrient, value: string) => void
  chosen: Nutrient[]
  onChoose: (key: Nutrient, chosen: boolean) => void
}) {
  const [group, setGroup] = useState<NutrientGroup>('carbohydrates')
  const [query, setQuery] = useState('')
  const words = searchedAs(query)
  const found = words
    ? others.filter((key) =>
        searchedAs(say(`nutrients.${key}`)).includes(words),
      )
    : nutrientsIn(group)
  const fields = (keys: Nutrient[]) => (
    <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
      {keys.map((key) => (
        <NumberField
          key={key}
          label={say('foods.nutrient-label', {
            name: say(`nutrients.${key}`),
            unit: nutrientUnits[key],
          })}
          wrong={wrongNutrient(values[key] ?? '')}
          className="w-full"
          value={values[key] ?? ''}
          onChange={(value) => onChange(key, value)}
        />
      ))}
    </div>
  )
  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-n-xs font-bold text-n-muted">
          {say('foods.nutrients')}
        </legend>
        <p className="text-n-xs text-n-muted">{say('foods.nutrients-note')}</p>
        {fields(basicNutrients)}
      </fieldset>
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-n-xs font-bold text-n-muted">
          {say('foods.nutrients-more')}
        </legend>
        <p className="text-n-xs text-n-muted">
          {say('foods.nutrients-more-note')}
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={labelLook}>
            {say('foods.nutrients-group')}
            <select
              className={cn(newFieldLook, 'w-full')}
              value={group}
              onChange={(event) => {
                setGroup(event.target.value as NutrientGroup)
                // The group chosen is what is shown, not the search.
                setQuery('')
              }}
            >
              {nutrientGroups.map((key) => (
                <option key={key} value={key}>
                  {say(`nutrient-groups.${key}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={labelLook}>
            {say('foods.nutrients-search')}
            <input
              type="search"
              className={cn(newFieldLook, 'w-full')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
        </div>
        {found.length ? (
          <ul
            aria-label={say('foods.nutrients-found')}
            className="flex flex-wrap gap-2"
          >
            {found.map((key) => (
              <li key={key}>
                <CheckChip
                  checked={chosen.includes(key)}
                  onChange={(on) => onChoose(key, on)}
                >
                  {say(`nutrients.${key}`)}
                </CheckChip>
              </li>
            ))}
          </ul>
        ) : (
          <p role="status" className="text-n-sm text-n-muted">
            {say('foods.nutrients-not-found')}
          </p>
        )}
        {chosen.length > 0 &&
          fields(others.filter((key) => chosen.includes(key)))}
      </fieldset>
    </>
  )
}
