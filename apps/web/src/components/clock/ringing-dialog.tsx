import { useState } from 'react'

import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { useCanChime } from '#/lib/clock/chime'
import type { Ringing } from '#/lib/clock/clock-store'
import { extend, snooze, stopRinging } from '#/lib/clock/ring-actions'
import { useClockData } from '#/lib/clock/use-clock-data'

const clockTime = new Intl.DateTimeFormat('ja-JP', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/**
 * What is sounding, on whatever page is open. Only its own buttons end it:
 * no 閉じる, Esc or click outside, so it never goes quiet unseen.
 */
export function RingingDialog({ ring }: { ring: Ringing | undefined }) {
  const { change } = useClockData()
  const sounds = useCanChime()
  const [failed, setFailed] = useState(false)
  const run = (action: Promise<void>) => {
    setFailed(false)
    action.catch(() => setFailed(true))
  }
  const alarm = ring?.kind === 'alarm'
  return (
    <Dialog
      // A new window for each, so a double press on one does not end the
      // next.
      key={ring?.key}
      closable={false}
      description={
        ring && alarm ? clockTime.format(new Date(ring.startedAt)) : undefined
      }
      footer={
        ring && (
          <>
            {alarm ? (
              <Button
                variant="outline"
                onClick={() => snooze(ring, Date.now())}
              >
                スヌーズ（{ring.snoozeMinutes}分）
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => run(extend(ring, change, Date.now()))}
              >
                1分延ばす
              </Button>
            )}
            <Button onClick={() => run(stopRinging(ring, change))}>
              止める
            </Button>
          </>
        )
      }
      open={!!ring}
      title={alarm ? 'アラーム' : 'タイマー'}
      onClose={() => undefined}
    >
      <p className="text-lg font-medium">
        {ring?.name ||
          (alarm ? 'アラームの時刻です' : 'タイマーが終わりました')}
      </p>
      {!sounds && (
        <p className="mt-2 text-xs text-muted-foreground">
          このブラウザが音を出させないため、音は鳴っていません。
        </p>
      )}
      {failed && (
        <p className="mt-2 text-sm text-destructive" role="alert">
          ほかの端末に伝えられませんでした。通信を確かめてください。
        </p>
      )}
    </Dialog>
  )
}
