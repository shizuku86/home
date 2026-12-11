import { Button } from '#/components/ui/button'
import { prepareChime, useCanChime } from '#/lib/clock/chime'
import { cn } from '#/lib/utils'

/**
 * Says the browser will not let the page sound, with the press that lets
 * it. Hidden, it keeps its place, so nothing moves under the pointer.
 */
export function SoundNotice({ shown }: { shown: boolean }) {
  const sounds = useCanChime()
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm',
        (sounds || !shown) && 'invisible',
      )}
      role="status"
    >
      <span className="flex-1">
        このブラウザは、いまは音を出させていません。鳴る時刻になっても音が出ません。
      </span>
      <Button size="sm" variant="outline" onClick={prepareChime}>
        音を鳴らせるようにする
      </Button>
    </div>
  )
}
