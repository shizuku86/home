import { useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { X } from 'lucide-react'

import { appBridge } from '#/lib/app-bridge'
import { prepareChime, useCanChime } from '#/lib/clock/chime'
import { changeById } from '#/lib/clock/clock-data'
import type { ClockData } from '#/lib/clock/clock-data'
import { updateClock, useClock } from '#/lib/clock/clock-store'
import {
  isRunning,
  pauseTimer,
  remaining,
  resumeTimer,
  startTimer,
} from '#/lib/clock/clock-timer'
import type { ClockTimer } from '#/lib/clock/clock-timer'
import { formatDuration } from '#/lib/clock/format-duration'
import { useClockData } from '#/lib/clock/use-clock-data'
import { useNow } from '#/lib/clock/use-now'
import { useKeyring } from '#/lib/keys/keyring-context'
import { currentLanguage } from '#/lib/text/language'
import { cn } from '#/lib/utils'
import { KeysSetup } from '../settings/key-states'
import { NewUnlockForm } from '../keys/new-unlock-form'
import { NewButton } from '../new-button'
import { newButtonLook } from '../new-button-look'
import { newFieldLook } from '../new-field-look'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'
import newKeysText from '#/text/new-keys.gen'
import newUtilitiesText from '#/text/new-utilities.gen'

const say = textOf(newUtilitiesText)
const sayClock = textOf(clockText)
const sayKeys = textOf(newKeysText)

const small = 'h-9 px-4 text-n-sm'
const noLength = { h: '', m: '', s: '' }

/**
 * The timers, the same ones as the clock page's, kept with the person's
 * keys: shown once those are open, and the password before.
 */
export function TimerTool() {
  const keyring = useKeyring()
  const name = say('timer')
  if (keyring.status === 'unlocked') return <Timers />
  if (keyring.status === 'loading')
    return (
      <p role="status" className="px-4 py-12 text-center text-n-muted">
        {say('timer.opening')}
      </p>
    )
  if (keyring.status === 'error')
    return (
      <p role="alert" className="px-4 py-8 text-n-danger">
        {keyring.error}
      </p>
    )
  return (
    <div className="px-4 py-8">
      <h3 className="text-n-lg font-bold">{sayKeys('title', { name })}</h3>
      {keyring.status === 'not-set-up' ? <KeysSetup /> : <NewUnlockForm />}
      <div className="mt-6 border-t border-n-line pt-4">
        <p className="text-n-sm text-n-muted">{sayKeys('elsewhere')}</p>
        <Link
          to="/old/clock"
          search={{ tab: 'timer' }}
          className={newButtonLook('secondary', cn('mt-3', small))}
        >
          {sayKeys('elsewhere-link', { name })}
        </Link>
      </div>
    </div>
  )
}

function Timers() {
  const { clock, change } = useClockData()
  const { timers, presets } = clock
  const now = useNow(timers.length ? 'second' : 'still')
  const [length, setLength] = useState(noLength)
  const [name, setName] = useState('')
  const [keep, setKeep] = useState(false)
  // Counts what is typed, so a slow save does not empty the next timer.
  const edits = useRef(0)
  const [failed, setFailed] = useState(false)
  const typed =
    (Number(length.h) * 3600 + Number(length.m) * 60 + Number(length.s)) * 1000
  const valid = typed > 0 && typed < 100 * 3600_000

  // One change at a time, and none for a moment after it: the second press
  // of a double press starts no second timer, and does not land on what
  // moved into the place of a timer just taken away.
  const busy = useRef(false)
  async function save(step: (clock: ClockData) => ClockData | undefined) {
    if (busy.current) return false
    busy.current = true
    setFailed(false)
    try {
      await change(step)
      return true
    } catch {
      setFailed(true)
      return false
    } finally {
      setTimeout(() => {
        busy.current = false
      }, 400)
    }
  }
  const begin = (label: string, ms: number, alsoKeep = false) => {
    // Starting is a press, which lets the page sound when the timer ends.
    prepareChime()
    const at = Date.now()
    return save((data) => ({
      ...data,
      timers: [...data.timers, startTimer(crypto.randomUUID(), label, ms, at)],
      presets: alsoKeep
        ? [
            ...data.presets,
            {
              id: crypto.randomUUID(),
              name: label || formatDuration(ms),
              length: ms,
            },
          ]
        : data.presets,
    }))
  }
  const step = (id: string, next: (timer: ClockTimer) => ClockTimer | null) =>
    void save((data) => {
      const changed = changeById(data.timers, id, next)
      return changed && { ...data, timers: changed }
    })

  return (
    <div className="px-4">
      <MissedTimers />
      <section className="border-b border-n-line py-5">
        <h3 className="mb-3 font-bold">{sayClock('timer-panel.h2')}</h3>
        {presets.length === 0 ? (
          <p className="text-n-sm text-n-muted">{sayClock('timer-panel.p')}</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <li
                key={preset.id}
                className="flex max-w-full rounded-full border border-n-line"
              >
                <button
                  type="button"
                  onClick={() => void begin(preset.name, preset.length)}
                  className="h-10 min-w-0 truncate rounded-l-full pr-2 pl-4 font-bold hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
                >
                  {preset.name}
                </button>
                <button
                  type="button"
                  aria-label={sayClock('timer-panel.aria-label', {
                    name: preset.name,
                  })}
                  onClick={() =>
                    void save((data) => {
                      const kept = changeById(
                        data.presets,
                        preset.id,
                        () => null,
                      )
                      return kept && { ...data, presets: kept }
                    })
                  }
                  className="flex h-10 w-9 shrink-0 items-center justify-center rounded-r-full border-l border-n-line text-n-muted hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="border-b border-n-line py-5">
        <h3 className="mb-3 font-bold">{sayClock('timer-panel.h2-2')}</h3>
        <form
          className="flex flex-col gap-3"
          onChange={() => {
            edits.current += 1
          }}
          onSubmit={(event) => {
            event.preventDefault()
            if (!valid) return
            const sent = edits.current
            void begin(name.trim(), typed, keep).then((saved) => {
              if (!saved || edits.current !== sent) return
              setLength(noLength)
              setName('')
              setKeep(false)
            })
          }}
        >
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['h', sayClock('timer-panel.map')],
                ['m', sayClock('timer-panel.map-2')],
                ['s', sayClock('timer-panel.map-3')],
              ] as const
            ).map(([unit, label]) => (
              <label key={unit} className="flex flex-col gap-1 text-n-sm">
                {label}
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={unit === 'h' ? 99 : 59}
                  value={length[unit]}
                  onChange={(event) =>
                    setLength({ ...length, [unit]: event.target.value })
                  }
                  className={cn(newFieldLook, 'w-20 text-n-body')}
                />
              </label>
            ))}
            <label className="flex min-w-40 flex-1 flex-col gap-1 text-n-sm">
              {sayClock('alarm-dialog.label-2')}
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={cn(newFieldLook, 'w-full text-n-body')}
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-n-sm">
              <input
                type="checkbox"
                checked={keep}
                onChange={(event) => setKeep(event.target.checked)}
                className="size-4 accent-n-accent"
              />
              {sayClock('timer-panel.label')}
            </label>
            <NewButton type="submit" disabled={!valid}>
              {sayClock('stopwatch-panel.button')}
            </NewButton>
          </div>
        </form>
        {failed && (
          <p role="alert" className="mt-3 text-n-sm text-n-danger">
            {sayClock('alarm-panel.set-error')}
          </p>
        )}
      </section>
      <section className="py-5">
        <h3 className="mb-1 font-bold">{sayClock('timer-panel.h2-3')}</h3>
        {timers.length === 0 ? (
          <p className="mt-2 text-n-sm text-n-muted">
            {sayClock('timer-panel.p-2')}
          </p>
        ) : (
          <ul>
            {timers.map((timer) => {
              const running = isRunning(timer)
              const label = timer.name || formatDuration(timer.length)
              return (
                <li
                  key={timer.id}
                  aria-label={label}
                  className="border-b border-n-line py-4"
                >
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="min-w-0 truncate">{label}</span>
                    <span className="text-n-3xl leading-none font-bold tabular-nums">
                      {formatDuration(remaining(timer, now), { up: true })}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap justify-end gap-2">
                    <NewButton
                      look="secondary"
                      className={small}
                      disabled={!running}
                      onClick={() =>
                        step(timer.id, (t) => pauseTimer(t, Date.now()))
                      }
                    >
                      {sayClock('stopwatch-panel.button-2')}
                    </NewButton>
                    <NewButton
                      look="secondary"
                      className={small}
                      disabled={running}
                      onClick={() =>
                        step(timer.id, (t) => resumeTimer(t, Date.now()))
                      }
                    >
                      {sayClock('timer-panel.button')}
                    </NewButton>
                    <NewButton
                      look="secondary"
                      className={small}
                      onClick={() => step(timer.id, () => null)}
                    >
                      {sayClock('timer-panel.button-2')}
                    </NewButton>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <p className="mt-3 text-n-xs leading-[1.7] text-n-muted">
          {sayClock('timer-panel.p-3')}
        </p>
        <SilentNotice shown={timers.length > 0} />
      </section>
    </div>
  )
}

/**
 * Says the browser will not let the page sound, with the press that lets
 * it; hidden, it keeps its place. Never in the Windows app, which plays
 * the sound itself.
 */
function SilentNotice({ shown }: { shown: boolean }) {
  const sounds = useCanChime()
  const hidden = sounds || !shown || appBridge() !== undefined
  return (
    <div
      role="status"
      className={cn(
        'mt-4 flex flex-wrap items-center justify-end gap-3 rounded-md border border-n-line bg-n-surface px-4 py-3',
        hidden && 'invisible',
      )}
    >
      <span className="min-w-48 flex-1 text-n-sm">
        {sayClock('sound-notice.span')}
      </span>
      <NewButton look="secondary" className={small} onClick={prepareChime}>
        {sayClock('sound-notice.button')}
      </NewButton>
    </div>
  )
}

/** Alarms and timers found long after their time: told, not rung. */
function MissedTimers() {
  const { missed } = useClock()
  if (!missed.length) return null
  const time = new Intl.DateTimeFormat(currentLanguage(), {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  return (
    <section
      aria-label={sayClock('missed-notice.p')}
      className="mt-4 rounded-md border border-n-line bg-n-surface px-4 py-3 text-n-sm"
    >
      <h3 className="font-bold">{sayClock('missed-notice.p')}</h3>
      <ul className="mt-1">
        {missed.map((item) => (
          <li key={item.key}>
            {time.format(item.at)}
            {item.name && <span className="ml-3">{item.name}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-n-xs text-n-muted">
        {sayClock('missed-notice.p-2')}
      </p>
      <NewButton
        look="secondary"
        className={cn('mt-3', small)}
        onClick={() => updateClock((state) => ({ ...state, missed: [] }))}
      >
        {sayClock('missed-notice.button')}
      </NewButton>
    </section>
  )
}
