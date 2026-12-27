import { useState } from 'react'

import type { ConsultService } from '#/lib/consult/consult-api'
import {
  consultKinds,
  consultLimits,
  consultPeriods,
} from '#/lib/consult/consult-kinds'
import type { ConsultKind, ConsultPeriod } from '#/lib/consult/consult-kinds'
import { NewButton } from '../new-button'
import { NewChoice } from '../new-choice'
import { NewDialog } from '../new-dialog'

import { textOf } from '#/lib/text/text'
import consultText from '#/text/consult.gen'

const say = textOf(consultText)

export interface ConsultChoice {
  service: ConsultService
  kinds: ReadonlySet<ConsultKind>
  period: ConsultPeriod
}

/** The records' text for the choice now: being read, read, or not readable. */
export type ConsultRecords =
  { state: 'reading' } | { state: 'read'; text: string } | { state: 'failed' }

const count = (value: number) => value.toLocaleString('ja-JP')

/**
 * What goes to the AI: which kinds of records (none until chosen), of how
 * many days, and to which AI. The very text can be read before it is sent.
 * Fixed while a conversation goes on.
 */
export function ConsultSetup({
  services,
  choice,
  onChange,
  records,
  fixed,
}: {
  services: ConsultService[]
  choice: ConsultChoice
  onChange: (choice: ConsultChoice) => void
  records: ConsultRecords
  fixed: boolean
}) {
  const [previewing, setPreviewing] = useState(false)
  const text = records.state === 'read' ? records.text : ''
  const tooLong = text.length > consultLimits.records
  return (
    <section
      aria-labelledby="consult-setup"
      className="border-b border-n-line px-4 py-4"
    >
      <h2 id="consult-setup" className="text-n-lg font-bold">
        {say('setup.title')}
      </h2>
      <fieldset disabled={fixed} className="mt-2">
        <legend className="text-n-xs font-bold text-n-muted">
          {say('setup.kinds')}
        </legend>
        <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
          {consultKinds.map((kind) => (
            <label key={kind} className="flex h-9 items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-n-ink"
                checked={choice.kinds.has(kind)}
                onChange={(event) => {
                  const kinds = new Set(choice.kinds)
                  if (event.target.checked) kinds.add(kind)
                  else kinds.delete(kind)
                  onChange({ ...choice, kinds })
                }}
              />
              {say(`kind.${kind}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-n-xs text-n-muted">{say('kind.note')}</p>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
        <NewChoice
          legend={say('setup.period')}
          options={consultPeriods.map((value) => ({
            value,
            label: say(`setup.period-${value}`),
          }))}
          value={choice.period}
          disabled={fixed}
          onChange={(period) => onChange({ ...choice, period })}
        />
        <NewChoice
          legend={say('setup.service')}
          options={services.map((value) => ({
            value,
            label: say(`setup.${value}`),
          }))}
          value={choice.service}
          disabled={fixed}
          onChange={(service) => onChange({ ...choice, service })}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <NewButton
          look="secondary"
          className="h-9 px-4 text-n-sm"
          aria-haspopup="dialog"
          disabled={!text}
          onClick={() => setPreviewing(true)}
        >
          {say('setup.preview')}
        </NewButton>
        <p
          role={records.state === 'failed' || tooLong ? 'alert' : 'status'}
          className={`min-w-0 flex-1 text-n-sm ${
            records.state === 'failed' || tooLong
              ? 'text-n-danger'
              : 'text-n-muted'
          }`}
        >
          {records.state === 'reading'
            ? say('setup.reading')
            : records.state === 'failed'
              ? say('setup.read-failed')
              : tooLong
                ? say('setup.too-long', {
                    count: count(text.length),
                    limit: count(consultLimits.records),
                  })
                : text
                  ? say('setup.size', { count: count(text.length) })
                  : say('setup.nothing')}
        </p>
      </div>
      {fixed && (
        <p className="mt-2 text-n-xs text-n-muted">{say('setup.fixed')}</p>
      )}
      {previewing && (
        <NewDialog
          title={say('preview.title')}
          description={say('preview.lead')}
          onClose={() => setPreviewing(false)}
        >
          <pre className="font-[inherit] text-n-sm break-words whitespace-pre-wrap">
            {text}
          </pre>
        </NewDialog>
      )}
    </section>
  )
}
