import { appBridge } from '#/lib/app-bridge'
import { prepareChime, useCanChime } from '#/lib/clock/chime'
import { updateClock, useClock } from '#/lib/clock/clock-store'
import { useKeyring } from '#/lib/keys/keyring-context'
import { currentLanguage } from '#/lib/text/language'
import { cn } from '#/lib/utils'
import { NewUnlockForm } from '../keys/new-unlock-form'
import { NewButton } from '../new-button'
import { KeysRecovery, KeysSetup } from '../settings/key-states'

import { textOf } from '#/lib/text/text'
import clockText from '#/text/clock.gen'
import newKeysText from '#/text/new-keys.gen'

const sayClock = textOf(clockText)
const sayKeys = textOf(newKeysText)

export const smallButton = 'h-9 px-4 text-n-sm'

/**
 * The alarms and timers are kept with the person's keys: shown once those
 * are open; before, the password (or the kept key, or, the very first
 * time, making the keys).
 */
export function ClockKeys({
  name,
  opening,
  children,
}: {
  /** What is shown once open, such as タイマー. */
  name: string
  /** Shown while the keys are read, such as タイマーを開いています…. */
  opening: string
  children: React.ReactNode
}) {
  const keyring = useKeyring()
  if (keyring.status === 'unlocked') return children
  if (keyring.status === 'loading')
    return (
      <p role="status" className="px-4 py-12 text-center text-n-muted">
        {opening}
      </p>
    )
  if (keyring.status === 'error')
    return (
      <p role="alert" className="px-4 py-8 text-n-danger">
        {keyring.error}
      </p>
    )
  return (
    <div className="px-4 py-8">
      <h3 className="text-n-lg font-bold">{sayKeys('title', { name })}</h3>
      {keyring.status === 'not-set-up' ? <KeysSetup /> : <NewUnlockForm />}
      {keyring.status === 'locked' && <KeysRecovery />}
    </div>
  )
}

/**
 * Says the browser will not let the page sound, with the press that lets
 * it; hidden, it keeps its place. Never in the Windows app, which plays
 * the sound itself.
 */
export function SilentNotice({ shown }: { shown: boolean }) {
  const sounds = useCanChime()
  const hidden = sounds || !shown || appBridge() !== undefined
  return (
    <div
      role="status"
      className={cn(
        'mt-4 flex flex-wrap items-center justify-end gap-3 rounded-md border border-n-line bg-n-surface px-4 py-3',
        hidden && 'invisible',
      )}
    >
      <span className="min-w-48 flex-1 text-n-sm">
        {sayClock('sound-notice.span')}
      </span>
      <NewButton
        look="secondary"
        className={smallButton}
        onClick={prepareChime}
      >
        {sayClock('sound-notice.button')}
      </NewButton>
    </div>
  )
}

/** Alarms and timers found long after their time: told, not rung. */
export function MissedNotice() {
  const { missed } = useClock()
  if (!missed.length) return null
  const time = new Intl.DateTimeFormat(currentLanguage(), {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  return (
    <section
      aria-label={sayClock('missed-notice.p')}
      className="mt-4 rounded-md border border-n-line bg-n-surface px-4 py-3 text-n-sm"
    >
      <h3 className="font-bold">{sayClock('missed-notice.p')}</h3>
      <ul className="mt-1">
        {missed.map((item) => (
          <li key={item.key}>
            {time.format(item.at)}
            {item.name && <span className="ml-3">{item.name}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-n-xs text-n-muted">
        {sayClock('missed-notice.p-2')}
      </p>
      <NewButton
        look="secondary"
        className={cn('mt-3', smallButton)}
        onClick={() => updateClock((state) => ({ ...state, missed: [] }))}
      >
        {sayClock('missed-notice.button')}
      </NewButton>
    </section>
  )
}
