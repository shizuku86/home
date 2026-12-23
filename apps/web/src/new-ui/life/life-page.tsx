import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, Moon, Play, Sun } from 'lucide-react'

import { useRoutine } from '#/components/routine/use-routine'
import { authClient } from '#/lib/auth-client'
import { errorText } from '#/lib/error-text'
import type { MorningRecords, StepState } from '#/lib/routine/routine-morning'
import {
  morningOf,
  morningSteps,
  sleptOn,
  wokeOn,
} from '#/lib/routine/routine-morning'
import { embedUrl, watchUrl } from '#/lib/routine/youtube'
import { goodMorning, goodNight } from '#/lib/sleep/presses'
import { relayPress } from '#/lib/sleep/sleep-relay'
import { sleepRoute } from '#/lib/sleep/sleep-route'
import { notePress } from '#/lib/sleep/sleep-today'
import { cn } from '#/lib/utils'
import { kgOf, kgText } from '#/lib/weight/weight-values'
import { NewSpaceGate } from '../keys/new-space-gate'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'
import { newFieldLook } from '../new-field-look'
import { NewFrame } from '../new-frame'

import { textOf } from '#/lib/text/text'
import newLifeText from '#/text/new-life.gen'

const say = textOf(newLifeText)

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
  })

const dateText = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('ja-JP', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  })
}

/** Now, again every minute: a page left open moves on to the next day. */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

type Routine = ReturnType<typeof useRoutine>

/**
 * 生活 (試作, docs/new-ui.md): one day from the top, おはよう first and
 * おやすみ last, the routine's steps between them. The steps are the
 * morning routine's of the current page; おはよう and おやすみ go to the
 * sleep records, the weight to the weight records, the rest are checked.
 */
export function LifePage() {
  const routine = useRoutine()
  const now = useNow()
  const records = routine.records
  const day = records && morningOf(now, records.dayStartHour)
  // おはよう and おやすみ are always the first and the last, wherever (or
  // whether) the routine has its おはよう: the steps between are the rest.
  const states =
    records && day
      ? morningSteps(day, records).filter((state) => state.step.kind !== 'wake')
      : undefined
  const woke = records && day ? wokeOn(day, records) : undefined
  const slept = records && day ? sleptOn(day, records) : undefined
  const count = states ? states.length + 2 : 0
  const done = states
    ? states.filter((state) => state.doneAt).length +
      (woke ? 1 : 0) +
      (slept ? 1 : 0)
    : 0
  return (
    <NewFrame
      title={say('title')}
      subtitle={
        day ? (
          <>
            {say('day', { date: dateText(day) })}{' '}
            <span data-testid="life-progress">
              {say('progress', { done, count })}
            </span>
          </>
        ) : undefined
      }
    >
      <NewSpaceGate
        route={sleepRoute}
        name={say('title')}
        opening={say('opening')}
        current="/routine"
      >
        {records && day && states ? (
          <LifeDay
            routine={routine}
            records={records}
            day={day}
            states={states}
            woke={woke}
            slept={slept}
            allDone={done === count}
          />
        ) : (
          <p role="status" className="px-4 py-12 text-center text-n-muted">
            {say('opening')}
          </p>
        )}
      </NewSpaceGate>
    </NewFrame>
  )
}

function LifeDay({
  routine,
  records,
  day,
  states,
  woke,
  slept,
  allDone,
}: {
  routine: Routine
  records: MorningRecords
  day: string
  states: StepState[]
  woke: string | undefined
  slept: string | undefined
  allDone: boolean
}) {
  const said = routine.error || routine.notice
  return (
    <div className="pb-6">
      {/* Always in place, so the list does not jump as it changes. */}
      <p
        role={routine.error ? 'alert' : 'status'}
        className={cn(
          'min-h-6 px-4 pt-2 text-n-sm',
          routine.error ? 'text-n-danger' : 'text-n-muted',
        )}
      >
        {said}
      </p>
      <ol aria-label={say('list')} className="px-4">
        <Row
          label={say('wake')}
          doneAt={woke}
          mark={<Sun aria-hidden="true" className="size-5" />}
        >
          <SleepPress
            key={day}
            kind="morning"
            doneAt={woke}
            onPressed={routine.reload}
          />
        </Row>
        {states.map((state, index) => (
          <StepRow
            key={state.step.id}
            state={state}
            number={index + 1}
            routine={routine}
            records={records}
            day={day}
          />
        ))}
        <Row
          label={say('sleep')}
          doneAt={slept}
          mark={<Moon aria-hidden="true" className="size-5" />}
          last
        >
          <SleepPress
            key={day}
            kind="night"
            doneAt={slept}
            onPressed={routine.reload}
          />
        </Row>
      </ol>
      {allDone && (
        <p
          role="status"
          className="mx-4 mt-4 rounded-2xl border border-n-line px-4 py-3 text-n-sm font-bold"
        >
          {say('all-done')}
        </p>
      )}
      <Link
        to="/settings/routine"
        className="mx-4 mt-6 inline-block text-n-sm text-n-accent hover:underline"
      >
        {say('steps')}
      </Link>
    </div>
  )
}

/**
 * One line of the day, on a thread down the left as Twitter's replies
 * are: its mark (a check once done), its name and when it was done, and
 * what does it underneath.
 */
function Row({
  label,
  doneAt,
  mark,
  check,
  last = false,
  children,
}: {
  label: string
  doneAt: string | undefined
  /** Shown in the circle while not done. */
  mark: React.ReactNode
  /** The circle is the checkbox, for a step done by checking it. */
  check?: {
    checked: boolean
    disabled: boolean
    onChange: (checked: boolean) => void
  }
  last?: boolean
  children?: React.ReactNode
}) {
  const done = check ? check.checked : !!doneAt
  const circle = cn(
    'relative z-[1] flex size-10 shrink-0 items-center justify-center rounded-full border-2',
    done
      ? 'border-n-ink bg-n-ink text-n-bg'
      : 'border-n-line bg-n-bg text-n-muted',
  )
  return (
    <li aria-label={label} className="relative flex gap-3">
      {/* The thread to the next line. */}
      {!last && (
        <span
          aria-hidden="true"
          className="absolute top-12 bottom-1 left-5 w-0.5 -translate-x-1/2 bg-n-line"
        />
      )}
      {check ? (
        <label
          className={cn(
            circle,
            'cursor-pointer hover:border-n-ink has-[:disabled]:cursor-default has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-n-accent',
          )}
        >
          <input
            type="checkbox"
            className="sr-only"
            checked={check.checked}
            disabled={check.disabled}
            onChange={(event) => check.onChange(event.target.checked)}
          />
          <span className="sr-only">{say('done')}</span>
          {done ? (
            <Check aria-hidden="true" className="size-5" strokeWidth={3} />
          ) : (
            mark
          )}
        </label>
      ) : (
        <span aria-hidden="true" className={circle}>
          {done ? (
            <Check aria-hidden="true" className="size-5" strokeWidth={3} />
          ) : (
            mark
          )}
        </span>
      )}
      <div className="min-w-0 flex-1 pb-6">
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-3">
          <h3 className="text-n-lg font-bold">{label}</h3>
          <p
            data-testid="step-state"
            className={cn('text-n-sm', doneAt ? 'text-n-ink' : 'text-n-muted')}
          >
            {doneAt ? say('done-at', { clock: clock(doneAt) }) : say('pending')}
          </p>
        </div>
        {children && <div className="mt-1">{children}</div>}
      </div>
    </li>
  )
}

function StepRow({
  state,
  number,
  routine,
  records,
  day,
}: {
  state: StepState
  number: number
  routine: Routine
  records: MorningRecords
  day: string
}) {
  const { step, doneAt } = state
  // The check shows at once while it is saved; a failed save puts it back.
  const [saving, setSaving] = useState<boolean>()
  const numberMark = <span className="text-n-sm font-bold">{number}</span>
  const check = {
    checked: saving ?? !!doneAt,
    disabled: routine.busy,
    onChange: (checked: boolean) => {
      setSaving(checked)
      void routine
        .change(
          (engine) =>
            engine.routine.mark({ day, stepId: step.id, done: checked }),
          { failed: say('failed') },
        )
        .finally(() => setSaving(undefined))
    },
  }
  switch (step.kind) {
    case 'weight':
      return (
        <Row label={step.label} doneAt={doneAt} mark={numberMark}>
          <WeightEntry routine={routine} records={records} day={day} />
        </Row>
      )
    case 'video':
      return (
        <Row label={step.label} doneAt={doneAt} mark={numberMark} check={check}>
          {step.videoId && (
            <VideoButton title={step.label} videoId={step.videoId} />
          )}
        </Row>
      )
    default:
      return (
        <Row
          label={step.label}
          doneAt={doneAt}
          mark={numberMark}
          check={check}
        />
      )
  }
}

/**
 * おはよう or おやすみ: one press records now in the sleep records. Once
 * recorded, the time instead, and the way to correct it.
 */
function SleepPress({
  kind,
  doneAt,
  onPressed,
}: {
  kind: 'morning' | 'night'
  doneAt: string | undefined
  /** Reads the records again: the button waits, so a second press records nothing twice. */
  onPressed: () => Promise<unknown>
}) {
  const user = authClient.useSession().data?.user.id
  const [busy, setBusy] = useState(false)
  // Recorded: the button stays off until the records show it, even when
  // reading them again fails (a second press would record twice). A new
  // day is a new row (keyed by the day), pressable again.
  const [recorded, setRecorded] = useState(false)
  const [error, setError] = useState<string>()
  const morning = kind === 'morning'
  if (doneAt)
    return (
      <p className="text-n-sm text-n-muted">
        {morning
          ? say('woke', { clock: clock(doneAt) })
          : say('slept', { clock: clock(doneAt) })}{' '}
        <Link to="/health/sleep" className="text-n-accent hover:underline">
          {say('fix')}
        </Link>
      </p>
    )
  const press = async () => {
    if (!user || recorded) return
    setBusy(true)
    setError(undefined)
    try {
      const at = new Date()
      const pressed = morning ? await goodMorning(at) : await goodNight(at)
      relayPress(user, pressed)
      notePress(user, pressed)
      setRecorded(true)
      await onPressed()
    } catch (cause) {
      setError(errorText(cause, say('failed')))
    } finally {
      setBusy(false)
    }
  }
  const Icon = morning ? Sun : Moon
  return (
    <div>
      <button
        type="button"
        disabled={busy || recorded || !user}
        className={newButtonLook('primary', 'h-10 gap-2 px-5 text-n-sm')}
        onClick={() => void press()}
      >
        <Icon aria-hidden="true" className="size-4" />
        {morning ? say('wake') : say('sleep')}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-n-xs text-n-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/** The weight of the day: a box and 記録する, then the weight recorded. */
function WeightEntry({
  routine,
  records,
  day,
}: {
  routine: Routine
  records: MorningRecords
  day: string
}) {
  const weight = records.weights.find((record) => record.day === day)
  const [text, setText] = useState('')
  const [invalid, setInvalid] = useState(false)
  if (weight)
    return (
      <p className="text-n-sm text-n-muted">
        {say('weighed', { kg: kgText(weight.kg) })}
      </p>
    )
  const save = () => {
    const kg = kgOf(text)
    if (kg === undefined) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    void routine.change((engine) => engine.weights.record({ day, kg }), {
      done: say('weight-saved', { kg: kgText(kg) }),
      failed: say('failed'),
    })
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
    >
      <input
        inputMode="decimal"
        aria-label={say('weight')}
        aria-invalid={invalid || undefined}
        placeholder="62.4"
        className={cn(newFieldLook, 'h-10 w-28 text-n-sm tabular-nums')}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <span aria-hidden="true" className="text-n-sm text-n-muted">
        {say('weight-unit')}
      </span>
      <button
        type="submit"
        disabled={routine.busy}
        className={newButtonLook('secondary', 'h-10 px-4 text-n-sm')}
      >
        {say('weight-save')}
      </button>
      {invalid && (
        <p role="alert" className="w-full text-n-xs text-n-danger">
          {say('weight-invalid')}
        </p>
      )}
    </form>
  )
}

/**
 * 動画を再生: the video in a window over the page. Nothing is asked of
 * YouTube until it opens.
 */
function VideoButton({ title, videoId }: { title: string; videoId: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className={newButtonLook('secondary', 'h-9 gap-1.5 px-4 text-n-sm')}
        onClick={() => setOpen(true)}
      >
        <Play aria-hidden="true" className="size-4" />
        {say('video-play')}
      </button>
      {open && (
        <NewDialog title={title} onClose={() => setOpen(false)}>
          <div className="aspect-video w-full overflow-hidden rounded-xl bg-n-ink">
            <iframe
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              className="size-full"
              referrerPolicy="strict-origin-when-cross-origin"
              src={embedUrl(videoId)}
              title={title}
            />
          </div>
          <a
            href={watchUrl(videoId)}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-block text-n-xs text-n-muted underline underline-offset-4 hover:text-n-ink"
          >
            {say('video-open')}
          </a>
        </NewDialog>
      )}
    </>
  )
}
