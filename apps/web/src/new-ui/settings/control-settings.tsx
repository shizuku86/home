import { useState } from 'react'

import { authClient } from '#/lib/auth-client'
import { changeControl, useControl } from '#/lib/control/control-store'
import { errorText } from '#/lib/error-text'
import { newButtonLook } from '../new-button-look'
import { SettingsSection } from './settings-section'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

/**
 * 制御 (docs/device-control.md): 制御する holds the phone, the tablet and
 * the PC together; 解除する frees them. Each button does only its own
 * thing, so pressing one twice changes nothing more.
 */
export function ControlSettings() {
  const user = authClient.useSession().data?.user.id
  const control = useControl(user)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const press = async (controlled: boolean) => {
    if (!user) return
    setBusy(true)
    setError('')
    try {
      await changeControl(user, controlled)
    } catch (caught) {
      setError(errorText(caught, say('control.failed')))
    } finally {
      setBusy(false)
    }
  }
  return (
    <SettingsSection title={say('control')} lead={say('control.lead')}>
      <p
        role="status"
        data-testid="control-state"
        className="mt-3 min-h-6 text-n-body font-bold"
      >
        {control === undefined
          ? ''
          : control.controlled
            ? say('control.on')
            : say('control.off')}
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={!user || busy}
          className={newButtonLook('primary', 'h-14')}
          onClick={() => void press(true)}
        >
          {say('control.hold')}
        </button>
        <button
          type="button"
          disabled={!user || busy}
          className={newButtonLook('secondary', 'h-14')}
          onClick={() => void press(false)}
        >
          {say('control.free')}
        </button>
      </div>
      <p role="alert" className="mt-2 min-h-5 text-n-sm text-n-danger">
        {error}
      </p>
    </SettingsSection>
  )
}
