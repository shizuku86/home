import { useState } from 'react'

import type { useRoutine } from '#/components/routine/use-routine'
import { secondsLeft } from '#/lib/routine/morning-screens'
import type { MorningStage } from '#/lib/routine/morning-screens'
import type { MorningRecords, StepState } from '#/lib/routine/routine-morning'
import { embedUrl } from '#/lib/routine/youtube'
import { WeightEntry } from '../life/weight-entry'
import { NewButton } from '../new-button'
import { CheckLine } from './check-line'
import { Failed } from './press-screen'
import { secondsText } from './seconds-text'
import { StepsHeader } from './steps-header'

import { textOf } from '#/lib/text/text'
import morningText from '#/text/morning.gen'

const say = textOf(morningText)

type Routine = ReturnType<typeof useRoutine>

/** One screen of the morning: its steps, the time it takes, and 次へ. */
export function MorningScreen({
  routine,
  records,
  stage,
  now,
}: {
  routine: Routine
  records: MorningRecords
  stage: Extract<MorningStage, { kind: 'screen' }>
  now: number
}) {
  const left = secondsLeft(stage, now)
  const allDone = stage.steps.every((state) => state.doneAt)
  const last = stage.index === stage.count - 1
  const leave = async () => {
    const saved = await routine.change(
      (engine) =>
        engine.routine.mark({
          day: stage.day,
          stepId: stage.leaves,
          done: true,
        }),
      { failed: say('failed') },
    )
    // The page under the cover shows what was done.
    if (saved && last) routine.tellOthers()
  }
  return (
    <>
      <StepsHeader
        title={say('title')}
        index={stage.index}
        count={stage.count}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto py-6">
        <ul aria-label={say('list')} className="my-auto grid gap-4">
          {stage.steps.map((state) => (
            <Step
              key={state.step.id}
              state={state}
              routine={routine}
              records={records}
              day={stage.day}
            />
          ))}
        </ul>
      </div>
      <div className="shrink-0">
        <Failed text={routine.error} />
        <p
          data-testid="morning-left"
          className="mb-3 min-h-6 text-center tabular-nums"
        >
          {left > 0
            ? say('left', { time: secondsText(left) })
            : allDone
              ? ''
              : say('unchecked')}
        </p>
        <NewButton
          disabled={left > 0 || !allDone || routine.busy}
          className="h-14 w-full text-n-lg"
          onClick={() => void leave()}
        >
          {last ? say('finish') : say('next')}
        </NewButton>
      </div>
    </>
  )
}

function Step({
  state,
  routine,
  records,
  day,
}: {
  state: StepState
  routine: Routine
  records: MorningRecords
  day: string
}) {
  const { step, doneAt } = state
  // The check shows at once while it is saved; a failed save puts it back.
  const [saving, setSaving] = useState<boolean>()
  if (step.kind === 'weight')
    return (
      <li className="rounded-2xl border border-n-line p-4">
        <p className="mb-2 text-n-lg font-bold">{step.label}</p>
        <WeightEntry routine={routine} records={records} day={day} />
      </li>
    )
  const checked = saving ?? !!doneAt
  return (
    <li className="overflow-hidden rounded-2xl border border-n-line">
      {step.kind === 'video' && step.videoId && (
        <div className="aspect-video w-full bg-black">
          <iframe
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            className="size-full"
            referrerPolicy="strict-origin-when-cross-origin"
            src={embedUrl(step.videoId, false)}
            title={step.label}
          />
        </div>
      )}
      <CheckLine
        label={step.label}
        checked={checked}
        disabled={routine.busy}
        onChange={(done) => {
          setSaving(done)
          void routine
            .change(
              (engine) => engine.routine.mark({ day, stepId: step.id, done }),
              { failed: say('failed') },
            )
            .finally(() => setSaving(undefined))
        }}
      />
    </li>
  )
}
