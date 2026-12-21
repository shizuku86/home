import { Button } from '#/components/ui/button'
import { appBridge } from '#/lib/app-bridge'
import { prepareChime, useCanChime } from '#/lib/clock/chime'
import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'

const say = textOf(clockText)
/**
 * Says the browser will not let the page sound, with the press that lets
 * it. Hidden, it keeps its place, so nothing moves under the pointer.
 * Never in the Windows app, which plays the sound itself.
 */
export function SoundNotice({ shown }: { shown: boolean }) {
  const sounds = useCanChime()
  const inApp = appBridge() !== undefined
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm',
        (sounds || !shown || inApp) && 'invisible',
      )}
      role="status"
    >
      <span className="flex-1">{say('sound-notice.span')}</span>
      <Button size="sm" variant="outline" onClick={prepareChime}>
        {say('sound-notice.button')}
      </Button>
    </div>
  )
}
