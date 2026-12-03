import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'

import { Button } from '#/components/ui/button'
import {
  goodMorning,
  goodNight,
  morning,
  notePress,
  undoPress,
} from '#/lib/sleep'
import type { Pressed, SleepRecord } from '#/lib/sleep'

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
  recent,
  dayStartHour,
  onChange,
}: {
  user: string
  recent: SleepRecord[]
  dayStartHour: number
  onChange?: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ pressed: Pressed; text: string }>()
  const [error, setError] = useState('')
  const wake = morning(new Date(), dayStartHour)

  async function press(kind: 'morning' | 'night') {
    setBusy(true)
    setError('')
    try {
      const pressed =
        kind === 'morning' ? await goodMorning(recent) : await goodNight()
      const time = clock(
        (kind === 'morning' ? pressed.record.wokeAt : pressed.record.sleptAt) ??
          new Date().toISOString(),
      )
      setDone({
        pressed,
        text:
          kind === 'morning'
            ? `おはようございます。${time}に起きたと記録しました。`
            : `おやすみなさい。${time}に寝たと記録しました。`,
      })
      notePress(user, pressed)
      onChange?.()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : '記録できませんでした。',
      )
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
      notePress(user, done.pressed, true)
      setDone(undefined)
      onChange?.()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : '取り消せませんでした。',
      )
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
      おはよう
    </Button>,
    <Button
      key="night"
      className="h-14 min-w-36 text-base"
      disabled={busy}
      variant={wake ? 'outline' : 'default'}
      onClick={() => void press('night')}
    >
      <Moon aria-hidden="true" />
      おやすみ
    </Button>,
  ]

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {wake ? buttons : buttons.reverse()}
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
            取り消す
          </Button>
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
