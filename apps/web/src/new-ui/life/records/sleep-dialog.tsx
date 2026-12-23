import { useId, useState } from 'react'

import type { SleepInput, SleepRecord } from '#/lib/sleep/sleep-types'
import { useSleepDraft } from '#/lib/sleep/use-sleep-draft'
import type { SleepDraftProblem } from '#/lib/sleep/use-sleep-draft'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../../new-button-look'
import { NewDialog } from '../../new-dialog'
import { newFieldLook } from '../../new-field-look'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

const problemText: Record<SleepDraftProblem, () => string> = {
  'no-date': () => say('sleep.form.no-date'),
  'no-time': () => say('sleep.form.no-time'),
  order: () => say('sleep.form.order'),
  future: () => say('sleep.form.future'),
}

const field = cn(newFieldLook, 'h-10 text-n-sm')

/**
 * 睡眠を追加 / 睡眠を編集, in a window: おやすみ, then the length or
 * おはよう (each follows the other, as on the current page), and whether
 * it was a nap. Nothing is saved until 保存する; while saving it cannot
 * be closed.
 */
export function SleepDialog({
  record,
  busy,
  error,
  onClose,
  onSave,
}: {
  record?: SleepRecord
  busy: boolean
  /** The last save's failure, said in the window. */
  error: string
  onClose: () => void
  onSave: (input: SleepInput) => void
}) {
  const formId = useId()
  const draft = useSleepDraft(record)
  const [problem, setProblem] = useState('')
  const { shownStart, shownEnd, shownLength } = draft
  return (
    <NewDialog
      title={record ? say('sleep.form.edit') : say('sleep.form.add')}
      closable={!busy}
      onClose={onClose}
      footer={
        <button
          type="submit"
          form={formId}
          disabled={busy}
          className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
        >
          {busy ? say('sleep.form.saving') : say('sleep.form.save')}
        </button>
      }
    >
      <form
        id={formId}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          const checked = draft.check()
          if ('problem' in checked) {
            setProblem(problemText[checked.problem]())
            return
          }
          setProblem('')
          onSave(checked.input)
        }}
      >
        <fieldset disabled={busy} className="grid gap-4">
          <fieldset className="grid gap-1">
            <legend className="mb-1 text-n-xs font-bold text-n-muted">
              {say('sleep.form.slept')}
            </legend>
            <div className="flex flex-wrap gap-2">
              <input
                type="time"
                aria-label={say('sleep.form.slept-time')}
                value={shownStart.time}
                className={cn(field, 'w-32')}
                onChange={(event) => draft.setStartTime(event.target.value)}
              />
              <input
                type="date"
                aria-label={say('sleep.form.slept-date')}
                value={shownStart.date}
                className={cn(field, 'w-40')}
                onChange={(event) => draft.setStartDate(event.target.value)}
              />
            </div>
          </fieldset>
          <fieldset className="grid gap-1">
            <legend className="mb-1 text-n-xs font-bold text-n-muted">
              {say('sleep.form.length')}
            </legend>
            <div className="flex items-center gap-2 text-n-sm">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                aria-label={say('sleep.form.hours')}
                value={shownLength.hours}
                className={cn(field, 'w-20')}
                onChange={(event) => draft.setHours(event.target.value)}
              />
              <span aria-hidden="true">{say('sleep.form.hours-unit')}</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                aria-label={say('sleep.form.minutes')}
                value={shownLength.minutes}
                className={cn(field, 'w-20')}
                onChange={(event) => draft.setMinutes(event.target.value)}
              />
              <span aria-hidden="true">{say('sleep.form.minutes-unit')}</span>
            </div>
          </fieldset>
          <fieldset className="grid gap-1">
            <legend className="mb-1 text-n-xs font-bold text-n-muted">
              {say('sleep.form.woke')}
            </legend>
            <div className="flex flex-wrap gap-2">
              <input
                type="time"
                aria-label={say('sleep.form.woke-time')}
                value={shownEnd.time}
                className={cn(field, 'w-32')}
                onChange={(event) => draft.setEndTime(event.target.value)}
              />
              <input
                type="date"
                aria-label={say('sleep.form.woke-date')}
                value={shownEnd.date}
                className={cn(field, 'w-40')}
                onChange={(event) => draft.setEndDate(event.target.value)}
              />
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-n-sm">
            <input
              type="checkbox"
              className="size-4 accent-n-accent"
              checked={draft.nap}
              onChange={(event) => draft.setNap(event.target.checked)}
            />
            {say('sleep.form.nap')}
          </label>
        </fieldset>
        <p className="text-n-xs text-n-muted">{say('sleep.form.note')}</p>
        {(problem || error) && (
          <p role="alert" className="text-n-sm text-n-danger">
            {problem || error}
          </p>
        )}
      </form>
    </NewDialog>
  )
}
