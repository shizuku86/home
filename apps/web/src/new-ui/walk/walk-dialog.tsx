import { useId, useState } from 'react'

import { dateValue, joinDateTime, timeValue } from '#/lib/sleep/moment-input'
import type { Walk } from '#/lib/walk/walk-types'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'
import { newFieldLook } from '../new-field-look'
import type { Walks } from './use-walks'

import { textOf } from '#/lib/text/text'
import walkText from '#/text/walk.gen'

const say = textOf(walkText)

/**
 * 散歩を追加 / 散歩を直す: the day and time of setting out and the time of
 * coming back, which may be left empty of a walk not come back from.
 */
export function WalkDialog({
  walks,
  walk,
  onClose,
}: {
  walks: Walks
  /** The walk corrected; none to add one. */
  walk?: Walk
  onClose: () => void
}) {
  const formId = useId()
  const [day, setDay] = useState(() =>
    dateValue(walk ? new Date(walk.startedAt) : new Date()),
  )
  const [from, setFrom] = useState(() =>
    walk ? timeValue(new Date(walk.startedAt)) : '',
  )
  const [to, setTo] = useState(() =>
    walk && walk.endedAt !== null ? timeValue(new Date(walk.endedAt)) : '',
  )
  const [problem, setProblem] = useState('')
  const [tried, setTried] = useState(false)
  const { busy } = walks

  const save = async () => {
    const start = day && from ? joinDateTime(day, from) : undefined
    if (!start) return setProblem(say('form.missing'))
    // The end of a walk that has one is not taken away by mistake.
    if (!to && walk?.endedAt !== null)
      return setProblem(say('form.missing-end'))
    const end = to ? joinDateTime(day, to) : undefined
    if (end && end < start) end.setDate(end.getDate() + 1)
    setProblem('')
    setTried(true)
    const saved = await walks.change(
      (engine) =>
        engine.walks.save(
          { startedAt: start.getTime(), endedAt: end?.getTime() ?? null },
          walk,
        ),
      { done: say('saved'), failed: say('failed') },
    )
    if (saved) onClose()
  }
  const said = problem || (tried && walks.error)
  const field = (
    label: string,
    type: 'date' | 'time',
    value: string,
    set: (value: string) => void,
  ) => (
    <label className="grid gap-1">
      <span className="text-n-xs font-bold text-n-muted">{label}</span>
      <input
        type={type}
        value={value}
        className={cn(
          newFieldLook,
          'h-10 text-n-sm',
          type === 'date' ? 'w-40' : 'w-32',
        )}
        onChange={(event) => set(event.target.value)}
      />
    </label>
  )
  return (
    <NewDialog
      title={walk ? say('form.edit') : say('form.add')}
      closable={!busy}
      onClose={onClose}
      footer={
        <button
          type="submit"
          form={formId}
          disabled={busy}
          className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
        >
          {busy ? say('form.saving') : say('form.save')}
        </button>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <fieldset disabled={busy} className="flex flex-wrap gap-3">
          {field(say('form.day'), 'date', day, setDay)}
          {field(say('form.start'), 'time', from, setFrom)}
          {field(say('form.end'), 'time', to, setTo)}
        </fieldset>
        <p className="mt-2 text-n-xs text-n-muted">{say('form.note')}</p>
        {said && (
          <p role="alert" className="mt-2 text-n-sm text-n-danger">
            {said}
          </p>
        )}
      </form>
    </NewDialog>
  )
}
