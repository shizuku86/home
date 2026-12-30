import { useState } from 'react'

import type { useRoutine } from '#/components/routine/use-routine'
import { NewButton } from '../new-button'
import { CheckLine } from './check-line'
import { Failed } from './press-screen'

import { textOf } from '#/lib/text/text'
import eveningText from '#/text/evening.gen'

const say = textOf(eveningText)

/** Something to do in the evening: checked, then 終わる. */
export function EveningCheck({
  routine,
  day,
  mark,
  label,
}: {
  routine: ReturnType<typeof useRoutine>
  day: string
  /** What it is kept under once done. */
  mark: string
  label: string
}) {
  const [checked, setChecked] = useState(false)
  const finish = async () => {
    const saved = await routine.change(
      (engine) => engine.routine.mark({ day, stepId: mark, done: true }),
      { failed: say('failed') },
    )
    if (saved) routine.tellOthers()
  }
  return (
    <>
      <h1 id="routine-cover-heading" className="shrink-0 text-n-lg font-bold">
        {say('title')}
      </h1>
      <div className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto py-6">
        <div className="rounded-2xl border border-n-line">
          <CheckLine
            label={label}
            checked={checked}
            disabled={routine.busy}
            onChange={setChecked}
          />
        </div>
      </div>
      <div className="shrink-0">
        <Failed text={routine.error} />
        <p className="mb-3 min-h-6 text-center">
          {checked ? '' : say('unchecked')}
        </p>
        <NewButton
          disabled={!checked || routine.busy}
          className="h-14 w-full text-n-lg"
          onClick={() => void finish()}
        >
          {say('finish')}
        </NewButton>
      </div>
    </>
  )
}
