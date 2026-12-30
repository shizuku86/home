import { useId, useState } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { Moon, Sun } from 'lucide-react'

import { appBridge } from '#/lib/app-bridge'
import { errorText } from '#/lib/error-text'
import { dateValue, typedMoment } from '#/lib/sleep/moment-input'
import { hoursText } from '#/lib/sleep/nights'
import { goodMorning, goodNight, undoPress } from '#/lib/sleep/presses'
import { morning } from '#/lib/sleep/sleep-day'
import { relayPress } from '#/lib/sleep/sleep-relay'
import { notePress, useSleepToday } from '#/lib/sleep/sleep-today'
import type { Pressed } from '#/lib/sleep/sleep-types'
import { lockedNight, needsRecord } from '#/lib/sleep/today-checks'
import { cn } from '#/lib/utils'
import { NewButton } from '../new-button'
import { newFieldLook } from '../new-field-look'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)

const clockOf = (value: string | Date) =>
  new Date(value).toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
  })

/**
 * Sleep comes first, in the new UI as in the old (each person's sleep
 * settings):
 * - until the day's sleep is recorded, おはよう and おやすみ stand over
 *   every page, and the page fades and cannot be used;
 * - after おやすみ, in the Windows app, everything stays closed until
 *   おはよう (elsewhere the night's screen covers, routine-cover.tsx).
 * 設定 stays open, so either can be turned off there.
 */
export function NewSleepPrompt({
  user,
  children,
}: {
  user: string
  children: (closed: boolean) => React.ReactNode
}) {
  const today = useSleepToday(user)
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  // Kept open after a press, to show what was recorded and to undo it.
  const [pressed, setPressed] = useState(false)
  const now = new Date()
  const night = appBridge() ? lockedNight(today, now) : undefined
  const asking = !night && needsRecord(today, now)
  const inSettings =
    pathname === '/settings' || pathname.startsWith('/settings/')
  const shown = !!today && (!!night || asking || pressed)
  const closed = shown && (!!night || asking) && !inSettings
  return (
    <>
      {children(closed)}
      {shown && (
        <div
          className={cn(
            'fixed z-40',
            closed
              ? 'inset-0 grid place-items-center bg-n-bg/70 px-4'
              : 'right-4 bottom-20 left-4 sm:bottom-4 sm:left-auto',
          )}
        >
          <section
            aria-label={say('sleep-prompt.h2-3')}
            data-testid="new-sleep-prompt"
            className="w-full max-w-[420px] rounded-2xl border border-n-line bg-n-bg p-5 shadow-[0_8px_32px_rgb(0_0_0/0.12)]"
          >
            <h2 className="text-n-lg font-bold">
              {night
                ? say('sleep-prompt.h2')
                : asking
                  ? say('sleep-prompt.h2-2')
                  : say('sleep-prompt.h2-3')}
            </h2>
            {(night || asking) && (
              <p className="mt-1 text-n-sm text-n-muted">
                {night
                  ? say('sleep-prompt.p', {
                      clock: clockOf(night.sleptAt!),
                    })
                  : say('sleep-prompt.p-2')}
              </p>
            )}
            <SleepPresses
              user={user}
              dayStartHour={today.settings.dayStartHour}
              only={night ? 'morning' : undefined}
              onChange={() => setPressed(true)}
            />
            {!night && !asking && (
              <NewButton
                look="secondary"
                className="mt-3 h-9 px-4 text-n-sm"
                onClick={() => setPressed(false)}
              >
                {say('account-menu.aria-label-2')}
              </NewButton>
            )}
          </section>
        </div>
      )}
    </>
  )
}

/**
 * おはよう and おやすみ: one press records now (or the time typed). What was
 * recorded is said, with 取り消す.
 */
function SleepPresses({
  user,
  dayStartHour,
  only,
  onChange,
}: {
  user: string
  dayStartHour: number
  only?: 'morning'
  onChange: () => void
}) {
  const ids = useId()
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ pressed: Pressed; text: string }>()
  const [error, setError] = useState('')
  const [typed, setTyped] = useState(() => ({
    date: dateValue(new Date()),
    time: '',
    dateChanged: false,
  }))
  const wake = only === 'morning' || morning(new Date(), dayStartHour)

  async function press(kind: 'morning' | 'night') {
    const at = typedMoment(typed)
    if (!at) {
      setError(say('sleep-buttons.set-error'))
      return
    }
    setBusy(true)
    setError('')
    try {
      const pressed =
        kind === 'morning' ? await goodMorning(at) : await goodNight(at)
      relayPress(user, pressed)
      setTyped({ date: dateValue(new Date()), time: '', dateChanged: false })
      const time = clockOf(
        (kind === 'morning' ? pressed.record.wokeAt : pressed.record.sleptAt) ??
          new Date().toISOString(),
      )
      setDone({
        pressed,
        text:
          kind === 'morning'
            ? pressed.kind === 'completed' && pressed.record.sleptAt
              ? say('sleep-buttons.text', {
                  time,
                  hoursText: hoursText(
                    (Date.parse(pressed.record.wokeAt ?? '') -
                      Date.parse(pressed.record.sleptAt)) /
                      3_600_000,
                  ),
                })
              : say('sleep-buttons.text-2', { time })
            : say('sleep-buttons.text-3', { time }),
      })
      notePress(user, pressed)
      onChange()
    } catch (cause) {
      setError(errorText(cause, say('sleep-buttons.error-text')))
    } finally {
      setBusy(false)
    }
  }

  async function undo() {
    if (!done) return
    setBusy(true)
    setError('')
    try {
      await undoPress(done.pressed)
      relayPress(user, done.pressed, true)
      notePress(user, done.pressed, true)
      setDone(undefined)
      onChange()
    } catch (cause) {
      setError(errorText(cause, say('sleep-buttons.error-text-2')))
    } finally {
      setBusy(false)
    }
  }

  const morningButton = (
    <NewButton
      key="morning"
      look={wake ? 'primary' : 'secondary'}
      disabled={busy}
      className="h-12 flex-1"
      onClick={() => void press('morning')}
    >
      <Sun aria-hidden="true" className="mr-2 size-5" />
      {say('sleep-buttons.button')}
    </NewButton>
  )
  const nightButton = (
    <NewButton
      key="night"
      look={wake ? 'secondary' : 'primary'}
      disabled={busy}
      className="h-12 flex-1"
      onClick={() => void press('night')}
    >
      <Moon aria-hidden="true" className="mr-2 size-5" />
      {say('sleep-buttons.button-2')}
    </NewButton>
  )
  return (
    <div className="mt-4">
      <div className="flex gap-2">
        {only
          ? morningButton
          : wake
            ? [morningButton, nightButton]
            : [nightButton, morningButton]}
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label
          className="grid gap-1 text-n-xs font-bold text-n-muted"
          htmlFor={`${ids}-time`}
        >
          {say('sleep-buttons.span')}
          <input
            id={`${ids}-time`}
            type="time"
            className={cn(newFieldLook, 'h-10 w-28')}
            disabled={busy}
            value={typed.time}
            onChange={(event) =>
              setTyped({ ...typed, time: event.target.value })
            }
          />
        </label>
        <label
          className="grid gap-1 text-n-xs font-bold text-n-muted"
          htmlFor={`${ids}-date`}
        >
          {say('sleep-buttons.span-2')}
          <input
            id={`${ids}-date`}
            type="date"
            required
            className={cn(newFieldLook, 'h-10 w-40')}
            disabled={busy}
            value={typed.date}
            onChange={(event) =>
              setTyped({
                ...typed,
                date: event.target.value || dateValue(new Date()),
                dateChanged: true,
              })
            }
          />
        </label>
      </div>
      <p className="mt-1 text-n-xs text-n-muted">
        {typed.time ? say('sleep-buttons.p') : say('sleep-buttons.p-2')}
      </p>
      {done && (
        <p
          role="status"
          className="mt-3 flex flex-wrap items-center gap-2 text-n-sm"
        >
          {done.text}
          <NewButton
            look="secondary"
            disabled={busy}
            className="h-8 px-3 text-n-sm"
            onClick={() => void undo()}
          >
            {say('sleep-buttons.button-3')}
          </NewButton>
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-n-sm text-n-danger">
          {error}
        </p>
      )}
    </div>
  )
}
