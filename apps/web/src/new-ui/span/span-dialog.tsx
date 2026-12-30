import { useId, useState } from 'react'

import { dateValue, joinDateTime, timeValue } from '#/lib/sleep/moment-input'
import type { Span } from '#/lib/span/span-types'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'
import { newFieldLook } from '../new-field-look'
import type { Spans } from './use-spans'

/**
 * 散歩を追加 / 散歩を直す (or 読書): the day and time it began and the time
 * it ended, which may be left empty of one that had none.
 */
export function SpanDialog({
  spans,
  span,
  onClose,
}: {
  spans: Spans
  /** The span corrected; none to add one. */
  span?: Span
  onClose: () => void
}) {
  const formId = useId()
  const [day, setDay] = useState(() =>
    dateValue(span ? new Date(span.startedAt) : new Date()),
  )
  const [from, setFrom] = useState(() =>
    span ? timeValue(new Date(span.startedAt)) : '',
  )
  const [to, setTo] = useState(() =>
    span && span.endedAt !== null ? timeValue(new Date(span.endedAt)) : '',
  )
  const [problem, setProblem] = useState('')
  const [tried, setTried] = useState(false)
  const { say, busy } = spans

  const save = async () => {
    const start = day && from ? joinDateTime(day, from) : undefined
    if (!start) return setProblem(say('form.missing'))
    // The end of a span that has one is not taken away by mistake.
    if (!to && span?.endedAt !== null)
      return setProblem(say('form.missing-end'))
    const end = to ? joinDateTime(day, to) : undefined
    if (end && end < start) end.setDate(end.getDate() + 1)
    setProblem('')
    setTried(true)
    const saved = await spans.save(
      { startedAt: start.getTime(), endedAt: end?.getTime() ?? null },
      span,
    )
    if (saved) onClose()
  }
  const said = problem || (tried && spans.error)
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
      title={span ? say('form.edit') : say('form.add')}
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
