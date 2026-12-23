import { createToolState } from '#/lib/utilities/tool-state'
import {
  convert,
  formatNumber,
  measureNames,
  numberOf,
  unitsOf,
} from '#/lib/utilities/units'
import type { Measure, Unit } from '#/lib/utilities/units'
import { currentLanguage } from '#/lib/text/language'
import { cn } from '#/lib/utils'
import { newFieldLook } from '../new-field-look'

import { textOf } from '#/lib/text/text'
import newUtilitiesText from '#/text/new-utilities.gen'

const say = textOf(newUtilitiesText)

const converter = createToolState<{
  measure: Measure
  value: string
  /** The unit typed in, kept for each measure. */
  from: Record<Measure, Unit>
}>({
  measure: 'length',
  value: '1',
  from: {
    length: 'm',
    weight: 'kg',
    area: 'm2',
    volume: 'l',
    temperature: 'celsius',
    speed: 'kmh',
    data: 'gb',
  },
})

/** A number in one unit, and what it is in every other of its measure. */
export function UnitsTool() {
  const state = converter.useValue()
  const { measure, value } = state
  const from = state.from[measure]
  const number = numberOf(value)
  const field = 'flex min-w-0 flex-col gap-1 text-n-sm'
  return (
    <div className="px-4 py-5">
      <label className={field}>
        {say('units.measure')}
        <select
          value={measure}
          onChange={(event) =>
            converter.change((current) => ({
              ...current,
              measure: event.target.value as Measure,
            }))
          }
          className={cn(newFieldLook, 'text-n-body')}
        >
          {measureNames.map((name) => (
            <option key={name} value={name}>
              {say(`measure.${name}`)}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className={field}>
          {say('units.value')}
          <input
            value={value}
            // Only temperatures go below zero, which that keyboard cannot type.
            inputMode={measure === 'temperature' ? undefined : 'decimal'}
            autoComplete="off"
            aria-invalid={value.trim() !== '' && number === undefined}
            onChange={(event) =>
              converter.change((current) => ({
                ...current,
                value: event.target.value,
              }))
            }
            className={cn(newFieldLook, 'w-full text-n-body tabular-nums')}
          />
        </label>
        <label className={field}>
          {say('units.from')}
          <select
            value={from}
            onChange={(event) =>
              converter.change((current) => ({
                ...current,
                from: {
                  ...current.from,
                  [measure]: event.target.value as Unit,
                },
              }))
            }
            className={cn(newFieldLook, 'w-full text-n-body')}
          >
            {unitsOf(measure).map((unit) => (
              <option key={unit} value={unit}>
                {say(`unit.${unit}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {number === undefined ? (
        <p
          role={value.trim() ? 'alert' : undefined}
          className={cn(
            'mt-6 text-n-sm',
            value.trim() ? 'text-n-danger' : 'text-n-muted',
          )}
        >
          {value.trim() ? say('units.invalid') : say('units.empty')}
        </p>
      ) : (
        <ul aria-label={say('units.results')} className="mt-4">
          {unitsOf(measure)
            .filter((unit) => unit !== from)
            .map((unit) => (
              <li
                key={unit}
                className="flex items-baseline justify-between gap-4 border-b border-n-line py-2.5"
              >
                <span className="text-n-sm text-n-muted">
                  {say(`unit.${unit}`)}
                </span>
                <span className="text-right text-n-lg font-bold break-all tabular-nums">
                  {formatNumber(
                    convert(measure, number, from, unit),
                    currentLanguage(),
                  )}
                </span>
              </li>
            ))}
        </ul>
      )}
      {(measure === 'area' || measure === 'volume') && (
        <p className="mt-4 text-n-xs leading-[1.7] text-n-muted">
          {say(`units.note.${measure}`)}
        </p>
      )}
    </div>
  )
}
