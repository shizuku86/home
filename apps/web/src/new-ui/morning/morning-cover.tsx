import { useEffect, useRef, useState } from 'react'
import { Check, Sun } from 'lucide-react'

import { useRoutine } from '#/components/routine/use-routine'
import { iosBridge } from '#/lib/app-bridge'
import { authClient } from '#/lib/auth-client'
import { useControl } from '#/lib/control/control-store'
import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import {
  appMorning,
  morningStage,
  secondsLeft,
} from '#/lib/routine/morning-screens'
import type { MorningStage } from '#/lib/routine/morning-screens'
import { routineChanged } from '#/lib/routine/routine-changed'
import type { MorningRecords, StepState } from '#/lib/routine/routine-morning'
import { embedUrl } from '#/lib/routine/youtube'
import { goodMorning } from '#/lib/sleep/presses'
import { relayPress } from '#/lib/sleep/sleep-relay'
import { notePress, useSleepToday } from '#/lib/sleep/sleep-today'
import { cn } from '#/lib/utils'
import { textScale } from '../accessibility/text-size'
import { useTextSize } from '../accessibility/use-text-size'
import { CoverDialog } from '../cover/cover-dialog'
import { WeightEntry } from '../life/weight-entry'
import { NewButton } from '../new-button'
import { isPhone } from '../phone/slide'
import { secondsText } from './seconds-text'

import { textOf } from '#/lib/text/text'
import morningText from '#/text/morning.gen'

const say = textOf(morningText)

type Routine = ReturnType<typeof useRoutine>

/**
 * The covered morning (docs/morning.md): on a phone, and in the iOS app on
 * an iPad too, おはよう and then the routine's screens stand over the whole
 * app until the last is done. The iOS app is told, so Screen Time holds
 * the other apps meanwhile. A computer's browser is not covered.
 */
export function MorningCover() {
  const userId = authClient.useSession().data?.user.id
  const signedOut = useKeyring().status === 'signed-out'
  const user = signedOut ? undefined : userId
  const routine = useRoutine()
  const { records, reload, busy } = routine
  const today = useSleepToday(user)
  const control = useControl(user)
  // Known only in the browser. Kept while the page is open: a phone turned
  // on its side is still one.
  const [covers, setCovers] = useState(false)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => setCovers(!!iosBridge() || isPhone()), [])

  const stage = covers && records ? morningStage(records, now) : undefined
  const every = stage ? 1000 : 20_000
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), every)
    return () => clearInterval(timer)
  }, [every])

  // Read again when the sleep records are (a press here or on another
  // device), and when the app is come back to; not while a change is being
  // made, which reads them again itself.
  const again = useRef(() => {})
  again.current = () => {
    setNow(new Date())
    if (covers && !busy) void reload()
  }
  useEffect(() => {
    if (today) again.current()
  }, [today])
  useEffect(() => {
    const shown = () => {
      if (document.visibilityState === 'visible') again.current()
    }
    document.addEventListener('visibilitychange', shown)
    return () => document.removeEventListener('visibilitychange', shown)
  }, [])

  const told = signedOut
    ? 'null'
    : user && records
      ? JSON.stringify({ user, ...appMorning(records, now) })
      : undefined
  useEffect(() => {
    if (!told) return
    // An app from before it takes this refuses it: nothing is held.
    iosBridge()
      ?.invoke('morning_changed', { state: JSON.parse(told) as unknown })
      .catch(() => undefined)
  }, [told])

  if (!user || !records || !stage) return null
  // While the devices are held (制御), its own screen covers the iOS app.
  if (control?.controlled && iosBridge()) return null
  return (
    <Cover
      user={user}
      routine={routine}
      records={records}
      stage={stage}
      now={now.getTime()}
    />
  )
}

function Cover({
  user,
  routine,
  records,
  stage,
  now,
}: {
  user: string
  routine: Routine
  records: MorningRecords
  stage: MorningStage
  now: number
}) {
  const size = useTextSize()
  return (
    <CoverDialog
      labelledBy="morning-cover-heading"
      testId="morning-cover"
      className="n-morning"
      // It stands outside the frame, which sets the size of the text.
      style={{ '--n-text-scale': textScale(size) } as React.CSSProperties}
    >
      <div className="mx-auto flex h-full max-w-[480px] flex-col px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {stage.kind === 'wake' ? (
          <Wake user={user} routine={routine} />
        ) : (
          <Screen
            key={stage.index}
            routine={routine}
            records={records}
            stage={stage}
            now={now}
          />
        )}
      </div>
    </CoverDialog>
  )
}

function Wake({ user, routine }: { user: string; routine: Routine }) {
  const [busy, setBusy] = useState(false)
  // Recorded: a second press would record twice, so it stays off even if
  // the records cannot be read again.
  const [recorded, setRecorded] = useState(false)
  const [error, setError] = useState('')
  const press = async () => {
    if (busy || recorded) return
    setBusy(true)
    setError('')
    try {
      const pressed = await goodMorning(new Date())
      setRecorded(true)
      relayPress(user, pressed)
      notePress(user, pressed)
      await routine.reload()
    } catch (cause) {
      setError(errorText(cause, say('failed')))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center">
        <Sun aria-hidden="true" className="size-14 text-n-accent" />
        <h1
          id="morning-cover-heading"
          className="mt-5 text-n-3xl font-extrabold"
        >
          {say('wake.heading')}
        </h1>
        <p className="mt-2 text-n-muted">{say('wake.note')}</p>
      </div>
      <Failed text={error || routine.error} />
      <NewButton
        disabled={busy || recorded}
        className="h-14 w-full shrink-0 text-n-lg"
        onClick={() => void press()}
      >
        {say('wake.press')}
      </NewButton>
    </>
  )
}

function Failed({ text }: { text: string | undefined }) {
  return (
    <p role="alert" className="min-h-6 py-1 text-n-sm text-n-danger">
      {text}
    </p>
  )
}

function Screen({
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
    if (saved && last) routineChanged()
  }
  return (
    <>
      <header className="shrink-0">
        <div className="flex items-baseline justify-between gap-3">
          <h1 id="morning-cover-heading" className="text-n-lg font-bold">
            {say('title')}
          </h1>
          <p data-testid="morning-count" className="text-n-muted tabular-nums">
            {say('count', { n: stage.index + 1, count: stage.count })}
          </p>
        </div>
        <div aria-hidden="true" className="mt-3 flex gap-1">
          {Array.from({ length: stage.count }, (_, i) => (
            <span
              key={i}
              className={cn(
                'h-1 flex-1 rounded-full',
                i <= stage.index ? 'bg-n-accent' : 'bg-n-line',
              )}
            />
          ))}
        </div>
      </header>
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
      <label className="flex min-h-16 cursor-pointer items-center gap-4 p-4 has-[:disabled]:cursor-default has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2 has-[:focus-visible]:outline-n-accent">
        <input
          type="checkbox"
          className="sr-only"
          checked={checked}
          disabled={routine.busy}
          onChange={(event) => {
            const done = event.target.checked
            setSaving(done)
            void routine
              .change(
                (engine) => engine.routine.mark({ day, stepId: step.id, done }),
                { failed: say('failed') },
              )
              .finally(() => setSaving(undefined))
          }}
        />
        <span
          aria-hidden="true"
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-full border-2',
            checked
              ? 'border-n-accent bg-n-accent text-n-bg'
              : 'border-n-muted',
          )}
        >
          {checked && <Check className="size-5" strokeWidth={3} />}
        </span>
        <span className="text-n-lg font-bold">{step.label}</span>
      </label>
    </li>
  )
}
