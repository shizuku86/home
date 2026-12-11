import { useEffect } from 'react'

import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { startChime, stopChime, useCanChime } from '#/lib/clock/chime'
import { updateClock, useClock } from '#/lib/clock/clock-store'
import { extendTimer, isDue } from '#/lib/clock/clock-timer'
import { formatDuration } from '#/lib/clock/format-duration'
import { useNow } from '#/lib/clock/use-now'

/** Rung longer than this, a timer stops by itself. */
const longest = 10 * 60_000

const drop = (id: string) =>
  updateClock((state) => ({
    ...state,
    timers: state.timers.filter((timer) => timer.id !== id),
  }))

/**
 * A timer that has ended, on whatever page is open: it sounds until 止める
 * or 1 分延ばす, the only ways out of the window.
 */
export function TimerAlert() {
  const { timers } = useClock()
  const now = useNow(timers.length ? 'second' : 'still')
  const due = timers.find((timer) => isDue(timer, now))
  const overdue =
    due?.endsAt != null && now - due.endsAt >= longest ? due.id : undefined
  useEffect(() => {
    if (overdue) drop(overdue)
  }, [overdue])
  const ringing = !!due && !overdue
  const sounds = useCanChime()
  useEffect(() => {
    if (!ringing) return
    startChime()
    return stopChime
  }, [ringing])
  return (
    <Dialog
      // A new window for each timer, so a double press on one does not
      // stop the next.
      key={due?.id}
      closable={false}
      description={due ? `${formatDuration(due.length)}のタイマー` : undefined}
      footer={
        due && (
          <>
            <Button
              variant="outline"
              onClick={() =>
                updateClock((state) => ({
                  ...state,
                  timers: state.timers.map((timer) =>
                    timer.id === due.id
                      ? extendTimer(timer, Date.now(), 60_000)
                      : timer,
                  ),
                }))
              }
            >
              1分延ばす
            </Button>
            <Button onClick={() => drop(due.id)}>止める</Button>
          </>
        )
      }
      open={ringing}
      title="タイマー"
      onClose={() => undefined}
    >
      <p className="text-lg font-medium">
        {due?.name || 'タイマーが終わりました'}
      </p>
      {!sounds && (
        <p className="mt-2 text-xs text-muted-foreground">
          このブラウザが音を出させないため、音は鳴っていません。
        </p>
      )}
    </Dialog>
  )
}
