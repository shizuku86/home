import { useState } from 'react'

import type { useRoutine } from '#/components/routine/use-routine'
import type { MorningRecords } from '#/lib/routine/routine-morning'
import { cn } from '#/lib/utils'
import { kgOf, kgText } from '#/lib/weight/weight-values'
import { newButtonLook } from '../new-button-look'
import { newFieldLook } from '../new-field-look'

import { textOf } from '#/lib/text/text'
import newLifeText from '#/text/new-life.gen'

const say = textOf(newLifeText)

/** The weight of the day: a box and 記録する, then the weight recorded. */
export function WeightEntry({
  routine,
  records,
  day,
}: {
  routine: ReturnType<typeof useRoutine>
  records: MorningRecords
  day: string
}) {
  const weight = records.weights.find((record) => record.day === day)
  const [text, setText] = useState('')
  const [invalid, setInvalid] = useState(false)
  if (weight)
    return (
      <p className="text-n-sm text-n-muted">
        {say('weighed', { kg: kgText(weight.kg) })}
      </p>
    )
  const save = () => {
    const kg = kgOf(text)
    if (kg === undefined) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    void routine.change((engine) => engine.weights.record({ day, kg }), {
      done: say('weight-saved', { kg: kgText(kg) }),
      failed: say('failed'),
    })
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
    >
      <input
        inputMode="decimal"
        aria-label={say('weight')}
        aria-invalid={invalid || undefined}
        placeholder="62.4"
        className={cn(newFieldLook, 'h-10 w-28 text-n-sm tabular-nums')}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <span aria-hidden="true" className="text-n-sm text-n-muted">
        {say('weight-unit')}
      </span>
      <button
        type="submit"
        disabled={routine.busy}
        className={newButtonLook('secondary', 'h-10 px-4 text-n-sm')}
      >
        {say('weight-save')}
      </button>
      {invalid && (
        <p role="alert" className="w-full text-n-xs text-n-danger">
          {say('weight-invalid')}
        </p>
      )}
    </form>
  )
}
