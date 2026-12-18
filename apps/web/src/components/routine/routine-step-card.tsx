import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Check } from 'lucide-react'

import { YoutubePlayer } from '#/components/routine/youtube-player'
import { SleepButtons } from '#/components/sleep-buttons'
import { WeightForm } from '#/components/weight/weight-form'
import type { StepState } from '#/lib/routine/routine-morning'
import type { WeightRecord } from '#/lib/weight/weight-types'
import { kgText } from '#/lib/weight/weight-values'
import { cn } from '#/lib/utils'

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
  })

/**
 * One step of the morning: what it is, whether it is done, and what does
 * it. おはよう and the weight are recorded here; the others are checked.
 */
export function RoutineStepCard({
  state,
  number,
  morning,
  user,
  dayStartHour,
  weights,
  busy,
  onCheck,
  onWeight,
  onWoke,
}: {
  state: StepState
  number: number
  /** The morning's date. */
  morning: string
  user: string
  dayStartHour: number
  weights: WeightRecord[]
  busy: boolean
  /** Saves the check: true once saved. */
  onCheck: (done: boolean) => Promise<boolean>
  onWeight: (day: string, kg: number) => Promise<boolean>
  onWoke: () => void
}) {
  const { step, doneAt } = state
  const weight = weights.find((w) => w.day === morning)
  // The check shows at once while it is saved; a failed save puts it back.
  const [saving, setSaving] = useState<boolean>()
  const checkbox = (
    <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
      <input
        checked={saving ?? !!doneAt}
        className="size-5"
        disabled={busy}
        type="checkbox"
        onChange={(event) => {
          setSaving(event.target.checked)
          void onCheck(event.target.checked).finally(() => setSaving(undefined))
        }}
      />
      済んだ
    </label>
  )
  return (
    <li
      aria-label={step.label}
      className={cn(
        'rounded-2xl border p-5',
        doneAt && 'border-primary/40 bg-primary/5',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-3 text-lg font-semibold">
          <span className="grid size-8 shrink-0 place-items-center rounded-full border text-sm">
            {number}
          </span>
          {step.label}
        </h3>
        <p
          className={cn(
            'flex items-center gap-1 text-sm',
            doneAt ? 'text-primary' : 'text-muted-foreground',
          )}
          data-testid="step-state"
        >
          {doneAt ? (
            <>
              <Check aria-hidden="true" className="size-4" />
              {clock(doneAt)} 済み
            </>
          ) : (
            'まだです'
          )}
        </p>
      </div>
      <div className="mt-4">
        {step.kind === 'wake' &&
          (doneAt ? (
            <p className="text-sm">
              {clock(doneAt)} に起きたと記録しています。直すときは
              <Link className="underline underline-offset-4" to="/health/sleep">
                睡眠
              </Link>
              のページで。
            </p>
          ) : (
            <SleepButtons
              user={user}
              dayStartHour={dayStartHour}
              only="morning"
              onChange={onWoke}
            />
          ))}
        {step.kind === 'weight' &&
          (weight ? (
            <p className="text-sm">
              今朝は {kgText(weight.kg)} と記録しています。直すときは
              <Link
                className="underline underline-offset-4"
                to="/health/weight"
              >
                体重
              </Link>
              のページで。
            </p>
          ) : (
            <WeightForm
              busy={busy}
              initialDay={morning}
              records={weights}
              onSave={onWeight}
            />
          ))}
        {step.kind === 'video' && step.videoId && (
          <div className="grid gap-3">
            <YoutubePlayer title={step.label} videoId={step.videoId} />
            {checkbox}
          </div>
        )}
        {step.kind === 'check' && checkbox}
      </div>
    </li>
  )
}
