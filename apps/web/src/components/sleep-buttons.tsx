import { useId, useState } from 'react'
import { errorText } from '#/lib/error-text'
import { Moon, Sun } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { dateValue, typedMoment } from '#/lib/sleep/moment-input'
import { hoursText } from '#/lib/sleep/nights'
import { goodMorning, goodNight, undoPress } from '#/lib/sleep/presses'
import { relayPress } from '#/lib/sleep/sleep-relay'
import { morning } from '#/lib/sleep/sleep-day'
import { notePress } from '#/lib/sleep/sleep-today'
import type { Pressed } from '#/lib/sleep/sleep-types'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
const clock = (value: string) =>
  new Date(value).toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
  })

/**
 * おはよう and おやすみ: one press records now. What was recorded is shown
 * with a way to take it back.
 */
export function SleepButtons({
  user,
  dayStartHour,
  only,
  onChange,
}: {
  user: string
  dayStartHour: number
  /** Only one of the two (おはよう while the night keeps the app closed). */
  only?: 'morning'
  onChange?: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ pressed: Pressed; text: string }>()
  const [error, setError] = useState('')
  const [typed, setTyped] = useState(() => ({
    date: dateValue(new Date()),
    time: '',
    dateChanged: false,
  }))
  const wake = only === 'morning' || morning(new Date(), dayStartHour)
  const ids = useId()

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
      const time = clock(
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
      onChange?.()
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
      onChange?.()
    } catch (cause) {
      setError(errorText(cause, say('sleep-buttons.error-text-2')))
    } finally {
      setBusy(false)
    }
  }

  const buttons = [
    <Button
      key="morning"
      className="h-14 min-w-36 text-base"
      disabled={busy}
      variant={wake ? 'default' : 'outline'}
      onClick={() => void press('morning')}
    >
      <Sun aria-hidden="true" />
      {say('sleep-buttons.button')}
    </Button>,
    <Button
      key="night"
      className="h-14 min-w-36 text-base"
      disabled={busy}
      variant={wake ? 'outline' : 'default'}
      onClick={() => void press('night')}
    >
      <Moon aria-hidden="true" />
      {say('sleep-buttons.button-2')}
    </Button>,
  ]

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {only ? buttons[0] : wake ? buttons : buttons.reverse()}
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm" htmlFor={`${ids}-time`}>
          <span className="font-medium">{say('sleep-buttons.span')}</span>
          <input
            className={`${inputClassName} w-32`}
            disabled={busy}
            id={`${ids}-time`}
            type="time"
            value={typed.time}
            onChange={(event) =>
              setTyped({ ...typed, time: event.target.value })
            }
          />
        </label>
        <label className="grid gap-1 text-sm" htmlFor={`${ids}-date`}>
          <span className="font-medium">{say('sleep-buttons.span-2')}</span>
          <input
            className={`${inputClassName} w-40`}
            disabled={busy}
            id={`${ids}-date`}
            required
            type="date"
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
        <p className="pb-2 text-xs text-muted-foreground">
          {typed.time ? say('sleep-buttons.p') : say('sleep-buttons.p-2')}
        </p>
      </div>
      {done && (
        <p
          role="status"
          className="mt-3 flex flex-wrap items-center gap-2 text-sm"
        >
          {done.text}
          <Button
            disabled={busy}
            size="sm"
            variant="ghost"
            onClick={() => void undo()}
          >
            {say('sleep-buttons.button-3')}
          </Button>
        </p>
      )}
      <FormAlert className="mt-3" message={error} />
    </div>
  )
}
