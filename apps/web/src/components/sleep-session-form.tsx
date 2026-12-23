import { useId, useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { useSleepDraft } from '#/lib/sleep/use-sleep-draft'
import type { SleepDraftProblem } from '#/lib/sleep/use-sleep-draft'
import type { SleepInput, SleepRecord } from '#/lib/sleep/sleep-types'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)

const problemText: Record<SleepDraftProblem, () => string> = {
  'no-date': () => say('sleep-session-form.set-error'),
  'no-time': () => say('sleep-session-form.set-error-2'),
  order: () => say('sleep-session-form.set-error-3'),
  future: () => say('sleep-session-form.set-error-4'),
}
// The shared input style is full width; these sit side by side.
const field = inputClassName.replace('w-full', '')

/**
 * One sleep: when it began (おやすみ) and when it ended (おはよう), or how
 * long it lasted. Either end may be left empty.
 */
export function SleepSessionForm({
  record,
  busy,
  submitLabel,
  onCancel,
  onSave,
}: {
  record?: SleepRecord
  busy: boolean
  submitLabel: string
  onCancel?: () => void
  onSave: (input: SleepInput) => void
}) {
  const draft = useSleepDraft(record)
  const { shownStart, shownEnd, shownLength, nap } = draft
  const [error, setError] = useState('')
  const ids = useId()

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const checked = draft.check()
        if ('problem' in checked) {
          setError(problemText[checked.problem]())
          return
        }
        setError('')
        onSave(checked.input)
      }}
    >
      <fieldset disabled={busy} className="grid gap-4">
        <fieldset className="grid gap-1">
          <legend className="mb-1.5 text-sm font-medium">
            {say('sleep-buttons.button-2')}
          </legend>
          <div className="flex flex-wrap gap-2">
            <input
              aria-label={say('sleep-session-form.aria-label')}
              className={`${field} w-32`}
              type="time"
              value={shownStart.time}
              onChange={(event) => draft.setStartTime(event.target.value)}
            />
            <input
              aria-label={say('sleep-session-form.aria-label-2')}
              className={`${field} w-40`}
              type="date"
              value={shownStart.date}
              onChange={(event) => draft.setStartDate(event.target.value)}
            />
          </div>
        </fieldset>
        <fieldset className="grid gap-1">
          <legend className="mb-1.5 text-sm font-medium">
            {say('sleep-session-form.legend')}
          </legend>
          <div className="flex items-center gap-2">
            <input
              aria-label={say('sleep-session-form.aria-label-3')}
              className={`${field} w-20`}
              id={`${ids}-hours`}
              inputMode="numeric"
              min={0}
              type="number"
              value={shownLength.hours}
              onChange={(event) => draft.setHours(event.target.value)}
            />
            <label className="shrink-0 text-sm" htmlFor={`${ids}-hours`}>
              {say('sleep-session-form.label')}
            </label>
            <input
              aria-label={say('sleep-session-form.aria-label-4')}
              className={`${field} w-20`}
              id={`${ids}-minutes`}
              inputMode="numeric"
              max={59}
              min={0}
              type="number"
              value={shownLength.minutes}
              onChange={(event) => draft.setMinutes(event.target.value)}
            />
            <label className="shrink-0 text-sm" htmlFor={`${ids}-minutes`}>
              {say('sleep-session-form.label-2')}
            </label>
          </div>
        </fieldset>
        <fieldset className="grid gap-1">
          <legend className="mb-1.5 text-sm font-medium">
            {say('sleep-buttons.button')}
          </legend>
          <div className="flex flex-wrap gap-2">
            <input
              aria-label={say('sleep-session-form.aria-label-5')}
              className={`${field} w-32`}
              type="time"
              value={shownEnd.time}
              onChange={(event) => draft.setEndTime(event.target.value)}
            />
            <input
              aria-label={say('sleep-session-form.aria-label-6')}
              className={`${field} w-40`}
              type="date"
              value={shownEnd.date}
              onChange={(event) => draft.setEndDate(event.target.value)}
            />
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm">
          <input
            checked={nap}
            className="size-4"
            type="checkbox"
            onChange={(event) => draft.setNap(event.target.checked)}
          />
          {say('sleep-session-form.label-3')}
        </label>
      </fieldset>
      <p className="text-xs text-muted-foreground">
        {say('sleep-session-form.p')}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={onCancel}
          >
            {say('sleep-session-form.button')}
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? say('sleep-session-form.button-2') : submitLabel}
        </Button>
      </div>
    </form>
  )
}
