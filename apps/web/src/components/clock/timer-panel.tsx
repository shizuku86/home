import { useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { prepareChime, useCanChime } from '#/lib/clock/chime'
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
import { useNow } from '#/lib/clock/use-now'
import { cn } from '#/lib/utils'

const quick = [1, 3, 5, 10, 25] as const

function begin(name: string, length: number) {
  // Starting is a press, which lets the page sound when the timer ends.
  prepareChime()
  updateClock((state) => ({
    ...state,
    timers: [
      ...state.timers,
      startTimer(crypto.randomUUID(), name, length, Date.now()),
    ],
  }))
}

function change(id: string, step: (timer: ClockTimer) => ClockTimer | null) {
  updateClock((state) => ({
    ...state,
    timers: state.timers.flatMap((timer) => {
      if (timer.id !== id) return [timer]
      const next = step(timer)
      return next ? [next] : []
    }),
  }))
}

/** Starting timers, and the ones going: several at once. */
export function TimerPanel() {
  const { timers } = useClock()
  const now = useNow(timers.length ? 'second' : 'still')
  const sounds = useCanChime()
  const [length, setLength] = useState({ h: '', m: '', s: '' })
  const [name, setName] = useState('')
  const typed =
    (Number(length.h) * 3600 + Number(length.m) * 60 + Number(length.s)) * 1000
  const valid = Number.isFinite(typed) && typed > 0 && typed < 100 * 3600_000
  return (
    <section aria-label="タイマー" className="grid gap-6 py-6">
      <div className="grid gap-3">
        <h2 className="text-sm font-medium">すぐ始める</h2>
        <div className="flex flex-wrap gap-2">
          {quick.map((minutes) => (
            <Button
              key={minutes}
              variant="outline"
              onClick={() => begin(`${minutes}分`, minutes * 60_000)}
            >
              {minutes}分
            </Button>
          ))}
        </div>
      </div>
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) return
          begin(name.trim(), typed)
          setLength({ h: '', m: '', s: '' })
          setName('')
        }}
      >
        <h2 className="text-sm font-medium">長さを決めて始める</h2>
        <div className="flex flex-wrap items-end gap-2">
          {(
            [
              ['h', '時間'],
              ['m', '分'],
              ['s', '秒'],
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
            名前（任意）
            <input
              className={inputClassName}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <Button disabled={!valid} type="submit">
            開始
          </Button>
        </div>
      </form>
      <div className="grid gap-2">
        <h2 className="text-sm font-medium">動いているタイマー</h2>
        {timers.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            動いているタイマーはありません。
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
                      change(timer.id, (t) => pauseTimer(t, Date.now()))
                    }
                  >
                    一時停止
                  </Button>
                  <Button
                    disabled={running}
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      change(timer.id, (t) => resumeTimer(t, Date.now()))
                    }
                  >
                    再開
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => change(timer.id, () => null)}
                  >
                    取りやめ
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
        {/* Kept in place while hidden, so nothing moves under the pointer. */}
        <div
          className={cn(
            'flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm',
            (sounds || timers.length === 0) && 'invisible',
          )}
          role="status"
        >
          <span className="flex-1">
            このブラウザは、いまは音を出させていません。タイマーが終わっても音が鳴りません。
          </span>
          <Button size="sm" variant="outline" onClick={prepareChime}>
            音を鳴らせるようにする
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          タイマーは、このタブを開いている間だけ動きます。ほかのページに移っても鳴りますが、ブラウザは裏のタブの処理を遅らせることがあるので、時刻どおりに鳴るとは限りません。
        </p>
      </div>
    </section>
  )
}
