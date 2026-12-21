import { useState } from 'react'
import { StatusMessage } from '#/components/status-message'
import type { Notice } from '#/components/status-message'
import { useActingAccount } from '#/lib/acting-account'
import { useKeyring } from '#/lib/keys/keyring-context'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'

import { textOf } from '#/lib/text/text'
import sleepSettingsText from '#/text/sleep-settings.gen'

const say = textOf(sleepSettingsText)
/**
 * Whether each added account's followers see the sleep records too
 * (docs/accounts-design.md A2-4c): a checkbox each, off unless chosen.
 */
export function AccountSleepSharing() {
  const { setAccountSleep, canShare } = useSealedLibrary()
  const keyring = useKeyring()
  const { personas } = useActingAccount()
  const added = personas?.filter((p) => !p.first) ?? []
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Notice>()
  if (!added.length || !canShare) return null
  const entries = (keyring.vault?.personas ?? {}) as Record<
    string,
    { sleepShared?: boolean } | undefined
  >

  async function change(persona: string, shared: boolean) {
    setBusy(true)
    setMessage(undefined)
    try {
      await setAccountSleep(persona, shared)
      setMessage({
        text: shared
          ? say('account-sleep-sharing.text')
          : say('account-sleep-sharing.text-2'),
      })
    } catch {
      setMessage({
        error: true,
        text: shared
          ? say('account-sleep-sharing.text-3')
          : say('account-sleep-sharing.text-4'),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <fieldset className="mt-4 grid gap-1 text-sm">
      <legend className="font-medium">
        {say('account-sleep-sharing.legend')}
      </legend>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {added.map((persona) => (
          <label key={persona.id} className="flex items-center gap-2">
            <input
              checked={entries[persona.id]?.sleepShared === true}
              className="size-4"
              disabled={busy || !entries[persona.id]}
              type="checkbox"
              onChange={(event) =>
                void change(persona.id, event.target.checked)
              }
            />
            {persona.name}
          </label>
        ))}
      </div>
      <StatusMessage message={message} size="xs" />
    </fieldset>
  )
}
