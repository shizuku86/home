import { Pencil } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { wakeAlarmText } from '#/lib/clock/wake-alarm'
import type { WakeAlarm } from '#/lib/clock/wake-alarm'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)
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
      aria-label={say('wake-alarm-row.span-2')}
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
        <span className="sr-only">{say('wake-alarm-row.span')}</span>
        {say('wake-alarm-row.label')}
      </label>
      <span className="text-lg">{say('wake-alarm-row.span-2')}</span>
      <span className="min-w-0 flex-1 text-sm">
        <span className="block">{wakeAlarmText(alarm)}</span>
        <span className="block text-xs text-muted-foreground">
          {say('wake-alarm-row.span-3')}
        </span>
      </span>
      <Button
        aria-label={say('wake-alarm-dialog.title')}
        size="icon"
        variant="outline"
        onClick={onEdit}
      >
        <Pencil />
      </Button>
    </div>
  )
}
