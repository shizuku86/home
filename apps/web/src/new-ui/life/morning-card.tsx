import { useState } from 'react'
import { Sunrise } from 'lucide-react'

import type { useRoutine } from '#/components/routine/use-routine'
import { morningPreset } from '#/lib/routine/morning-preset'
import { nextMorning, screensOf } from '#/lib/routine/morning-screens'
import type { MorningRecords } from '#/lib/routine/routine-morning'
import { routineChanged } from '#/lib/routine/routine-changed'
import { secondsText } from '../morning/seconds-text'
import { NewButton } from '../new-button'
import { NewDialog } from '../new-dialog'

import { textOf } from '#/lib/text/text'
import morningText from '#/text/morning.gen'

const say = textOf(morningText)

const dateText = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('ja-JP', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  })
}

/**
 * On 生活 until the mornings are covered: what they would be, and the
 * press that begins them. Then, until the first, which day it is.
 */
export function MorningCard({
  routine,
  records,
  day,
}: {
  routine: ReturnType<typeof useRoutine>
  records: MorningRecords
  day: string
}) {
  const [open, setOpen] = useState(false)
  if (records.coverFrom && records.coverFrom <= day) return null
  const next = nextMorning(new Date(), records.dayStartHour)
  const begin = async () => {
    const begun = await routine.change(
      (engine) =>
        engine.routine.savePlan({ steps: morningPreset(), coverFrom: next }),
      { failed: say('card.failed') },
    )
    if (!begun) return
    setOpen(false)
    routineChanged()
  }
  return (
    <section
      aria-label={say('title')}
      className="mx-4 mb-4 flex gap-3 rounded-2xl border border-n-line p-4"
    >
      <Sunrise aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <h3 className="text-n-body font-bold">{say('title')}</h3>
        {records.coverFrom ? (
          <p className="mt-0.5 text-n-sm text-n-muted">
            {say('card.begins', { date: dateText(records.coverFrom) })}
          </p>
        ) : (
          <>
            <p className="mt-0.5 text-n-sm text-n-muted">{say('card.lead')}</p>
            <NewButton
              className="mt-3 h-9 px-4 text-n-sm"
              onClick={() => setOpen(true)}
            >
              {say('card.open')}
            </NewButton>
          </>
        )}
      </div>
      {open && (
        <NewDialog
          title={say('title')}
          description={say('card.replaces')}
          closable={!routine.busy}
          onClose={() => setOpen(false)}
          footer={
            <NewButton disabled={routine.busy} onClick={() => void begin()}>
              {say('card.begin', { date: dateText(next) })}
            </NewButton>
          }
        >
          <ol className="grid gap-3">
            {screensOf(morningPreset()).map((screen, index) => (
              <li key={screen.steps[0].id} className="flex gap-3">
                <span className="w-5 shrink-0 text-n-sm font-bold text-n-muted">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  {screen.steps.map((step) => (
                    <span key={step.id} className="block">
                      {step.label}
                    </span>
                  ))}
                </span>
                <span className="shrink-0 text-n-sm text-n-muted">
                  {say('card.least', { time: secondsText(screen.seconds) })}
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-n-sm text-n-muted">{say('card.note')}</p>
          {routine.error && (
            <p role="alert" className="mt-2 text-n-sm text-n-danger">
              {routine.error}
            </p>
          )}
        </NewDialog>
      )}
    </section>
  )
}
