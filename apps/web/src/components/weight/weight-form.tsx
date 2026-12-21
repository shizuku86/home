import { useId, useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { dateValue } from '#/lib/sleep/moment-input'
import type { WeightRecord } from '#/lib/weight/weight-types'
import { kgOf, kgText } from '#/lib/weight/weight-values'

import { textOf } from '#/lib/text/text'
import weightText from '#/text/weight.gen'

const say = textOf(weightText)
const field = inputClassName.replace('w-full', '')

/**
 * The weight of a day, today unless another date is chosen. A day already
 * recorded is written over; the form says so before saving.
 */
export function WeightForm({
  records,
  fixedDay,
  busy,
  onSave,
}: {
  records: WeightRecord[]
  /**
   * The only day recorded, with no date to choose (the morning routine's
   * morning); left out, today unless another date is chosen.
   */
  fixedDay?: string
  busy: boolean
  /** Saves it: true once saved. */
  onSave: (day: string, kg: number) => Promise<boolean>
}) {
  const ids = useId()
  const [chosenDay, setDay] = useState(() => dateValue(new Date()))
  const day = fixedDay ?? chosenDay
  const [kg, setKg] = useState('')
  const [error, setError] = useState('')
  const recorded = records.find((r) => r.day === day)
  return (
    <form
      className="grid gap-4"
      // The page says what is wrong, in its own words.
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const value = kgOf(kg)
        if (!day) {
          setError(say('sealed-weights.record-refused'))
          return
        }
        if (day > dateValue(new Date())) {
          setError(say('weight-form.set-error'))
          return
        }
        if (value === undefined) {
          setError(say('sealed-weights.record-refused-2'))
          return
        }
        setError('')
        void onSave(day, value).then((saved) => {
          if (saved) setKg('')
        })
      }}
    >
      <fieldset disabled={busy} className="flex flex-wrap items-end gap-4">
        {fixedDay === undefined && (
          <div className="grid gap-1.5">
            <label className="text-sm font-medium" htmlFor={`${ids}-day`}>
              {say('weight-form.label')}
            </label>
            <input
              className={`${field} w-40`}
              id={`${ids}-day`}
              max={dateValue(new Date())}
              type="date"
              value={day}
              onChange={(event) => setDay(event.target.value)}
            />
          </div>
        )}
        <div className="grid gap-1.5">
          <label className="text-sm font-medium" htmlFor={`${ids}-kg`}>
            {say('weight-form.label-2')}
          </label>
          <input
            className={`${field} w-32`}
            id={`${ids}-kg`}
            inputMode="decimal"
            max={500}
            min={1}
            step={0.01}
            type="number"
            value={kg}
            onChange={(event) => setKg(event.target.value)}
          />
        </div>
        <Button type="submit">
          {busy ? say('weight-form.button') : say('weight-form.button-2')}
        </Button>
      </fieldset>
      {/* Kept in place, so the button does not move. */}
      <p className="min-h-5 text-xs text-muted-foreground">
        {recorded && say('weight-form.p', { kgText: kgText(recorded.kg) })}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
    </form>
  )
}
