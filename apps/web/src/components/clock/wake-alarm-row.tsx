import { Pencil } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { wakeAlarmText } from '#/lib/clock/wake-alarm'
import type { WakeAlarm } from '#/lib/clock/wake-alarm'

/** The wake alarm, first in the list: turned on or off, and changed. */
export function WakeAlarmRow({
  alarm,
  onTurn,
  onEdit,
}: {
  alarm: WakeAlarm
  onTurn: (on: boolean) => void
  onEdit: () => void
}) {
  return (
    <div
      aria-label="起床アラーム"
      className="flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3"
      role="group"
    >
      <label className="inline-flex items-center gap-2 text-sm">
        <input
          checked={alarm.on}
          className="size-4"
          type="checkbox"
          onChange={(event) => onTurn(event.target.checked)}
        />
        <span className="sr-only">起床アラームを</span>鳴らす
      </label>
      <span className="text-lg">起床アラーム</span>
      <span className="min-w-0 flex-1 text-sm">
        <span className="block">{wakeAlarmText(alarm)}</span>
        <span className="block text-xs text-muted-foreground">
          いまは Windows アプリでだけ鳴ります。
        </span>
      </span>
      <Button
        aria-label="起床アラームを変える"
        size="icon"
        variant="outline"
        onClick={onEdit}
      >
        <Pencil />
      </Button>
    </div>
  )
}
