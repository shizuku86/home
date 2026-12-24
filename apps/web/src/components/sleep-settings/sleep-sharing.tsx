import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { StatusMessage } from '#/components/status-message'
import type { Notice } from '#/components/status-message'
import { useKeyring } from '#/lib/keys/keyring-context'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { SettingCheckbox } from '#/components/setting-checkbox'

import { textOf } from '#/lib/text/text'
import sleepSettingsText from '#/text/sleep-settings.gen'

const say = textOf(sleepSettingsText)
/** Whether accepted followers see the sleep records (4.9). */
export function SleepSharing() {
  const { sleepVisibility, setSleepVisibility, canShare } = useSealedLibrary()
  const keyring = useKeyring()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Notice>()
  const isPublic = sleepVisibility === 'public'

  async function toggle() {
    setBusy(true)
    setMessage(undefined)
    try {
      await setSleepVisibility(isPublic ? 'private' : 'public')
      setMessage({
        text: isPublic
          ? say('sleep-sharing.text')
          : say('sleep-sharing.text-2'),
      })
    } catch {
      setMessage({
        error: true,
        text: isPublic
          ? say('sleep-sharing.text-3')
          : say('account-sleep-sharing.text-3'),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-1 text-sm">
      <SettingCheckbox
        checked={isPublic}
        description={say('sleep-sharing.description')}
        disabled={busy || !canShare}
        role="switch"
        title={say('sleep-sharing.title')}
        onChange={() => void toggle()}
      />
      {!canShare &&
        (keyring.status === 'locked' ? (
          <KeyUnlock />
        ) : (
          <p className="text-xs text-muted-foreground">
            {say('sleep-sharing.p')}
          </p>
        ))}
      <StatusMessage message={message} size="xs" />
      <Link
        className="text-xs underline underline-offset-4"
        to="/old/people/me"
      >
        {say('sleep-sharing.link')}
      </Link>
    </div>
  )
}
