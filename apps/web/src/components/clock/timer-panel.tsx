import { useState } from 'react'
import { X } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { SoundNotice } from '#/components/clock/sound-notice'
import { StatusMessage } from '#/components/status-message'
import type { Notice } from '#/components/status-message'
import { Button } from '#/components/ui/button'
import { prepareChime } from '#/lib/clock/chime'
import { changeById } from '#/lib/clock/clock-data'
import type { ClockData } from '#/lib/clock/clock-data'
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

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)
/**
 * Starting timers, and the ones going: several at once, the same on every
 * device (kept in the vault).
 */
export function TimerPanel() {
  const { clock, change } = useClockData()
  const { timers, presets } = clock
  const now = useNow(timers.length ? 'second' : 'still')
  const [length, setLength] = useState({ h: '', m: '', s: '' })
  const [name, setName] = useState('')
  const [keep, setKeep] = useState(false)
  const [message, setMessage] = useState<Notice>()
  const typed =
    (Number(length.h) * 3600 + Number(length.m) * 60 + Number(length.s)) * 1000
  const valid = Number.isFinite(typed) && typed > 0 && typed < 100 * 3600_000

  async function save(step: (clock: ClockData) => ClockData | undefined) {
    setMessage(undefined)
    try {
      await change(step)
      return true
    } catch {
      setMessage({
        error: true,
        text: say('alarm-panel.set-error'),
      })
      return false
    }
  }
  const begin = (label: string, ms: number, alsoKeep = false) => {
    // Starting is a press, which lets the page sound when the timer ends.
    prepareChime()
    return save((data) => ({
      ...data,
      timers: [
        ...data.timers,
        startTimer(crypto.randomUUID(), label, ms, Date.now()),
      ],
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
    <section
      aria-label={say('ringing-dialog.title-2')}
      className="grid gap-6 py-6"
    >
      <div className="grid gap-3">
        <h2 className="text-sm font-medium">{say('timer-panel.h2')}</h2>
        {presets.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {say('timer-panel.p')}
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {presets.map((preset) => (
              <li className="flex" key={preset.id}>
                <Button
                  className="rounded-r-none"
                  variant="outline"
                  onClick={() => void begin(preset.name, preset.length)}
                >
                  {preset.name}
                </Button>
                <Button
                  aria-label={say('timer-panel.aria-label', {
                    name: preset.name,
                  })}
                  className="rounded-l-none border-l-0"
                  size="icon"
                  variant="outline"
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
                >
                  <X />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) return
          void begin(name.trim(), typed, keep).then((saved) => {
            if (!saved) return
            setLength({ h: '', m: '', s: '' })
            setName('')
            setKeep(false)
          })
        }}
      >
        <h2 className="text-sm font-medium">{say('timer-panel.h2-2')}</h2>
        <div className="flex flex-wrap items-end gap-2">
          {(
            [
              ['h', say('timer-panel.map')],
              ['m', say('timer-panel.map-2')],
              ['s', say('timer-panel.map-3')],
            ] as const
          ).map(([unit, label]) => (
            <label className="grid gap-1 text-xs" key={unit}>
              {label}
              <input
                className={`${inputClassName} w-20`}
                inputMode="numeric"
                max={unit === 'h' ? 99 : 59}
                min={0}
                type="number"
                value={length[unit]}
                onChange={(event) =>
                  setLength({ ...length, [unit]: event.target.value })
                }
              />
            </label>
          ))}
          <label className="grid min-w-40 flex-1 gap-1 text-xs">
            {say('alarm-dialog.label-2')}
            <input
              className={inputClassName}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <Button disabled={!valid} type="submit">
            {say('stopwatch-panel.button')}
          </Button>
        </div>
        <label className="inline-flex items-center gap-2 text-sm">
          <input
            checked={keep}
            className="size-4"
            type="checkbox"
            onChange={(event) => setKeep(event.target.checked)}
          />
          {say('timer-panel.label')}
        </label>
      </form>
      <StatusMessage message={message} />
      <div className="grid gap-2">
        <h2 className="text-sm font-medium">{say('timer-panel.h2-3')}</h2>
        {timers.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {say('timer-panel.p-2')}
          </p>
        ) : (
          <ul className="grid gap-2">
            {timers.map((timer) => {
              const running = isRunning(timer)
              const label = timer.name || formatDuration(timer.length)
              return (
                <li
                  aria-label={label}
                  className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3"
                  key={timer.id}
                >
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {label}
                  </span>
                  <span className="text-2xl tabular-nums">
                    {formatDuration(remaining(timer, now), { up: true })}
                  </span>
                  <Button
                    disabled={!running}
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      step(timer.id, (t) => pauseTimer(t, Date.now()))
                    }
                  >
                    {say('stopwatch-panel.button-2')}
                  </Button>
                  <Button
                    disabled={running}
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      step(timer.id, (t) => resumeTimer(t, Date.now()))
                    }
                  >
                    {say('timer-panel.button')}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => step(timer.id, () => null)}
                  >
                    {say('timer-panel.button-2')}
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
        <SoundNotice shown={timers.length > 0} />
        <p className="text-xs text-muted-foreground">
          {say('timer-panel.p-3')}
        </p>
      </div>
    </section>
  )
}
