import { useRef } from 'react'
import { Button } from '#/components/ui/button'
import { useKeyring } from '#/lib/keys/keyring-context'
import { DeviceSection } from './device-section'
import { KeySetup } from './key-setup'
import { KeyUnlock } from './key-unlock'
import { RecoveryKeySection } from './recovery-key-section'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import keyFormsText from '#/text/key-forms.gen'

const say = textOf(keyFormsText)
/** The settings behind the encryption, in plain words. */
export function EncryptionSettings() {
  const keyring = useKeyring()
  // A refresh (after saving a new key, say) passes through 'loading':
  // keep showing what was there, so its message stays.
  const last = useRef(keyring.status)
  if (keyring.status !== 'loading') last.current = keyring.status
  const status = keyring.status === 'loading' ? last.current : keyring.status
  if (status === 'loading' || status === 'signed-out') return null
  if (status === 'error')
    return (
      <section className="mt-4 rounded-2xl border p-6">
        <FormAlert message={keyring.error} />
        <Button className="mt-4" onClick={() => void keyring.refresh()}>
          {say('encryption-settings.button')}
        </Button>
      </section>
    )
  if (status === 'not-set-up') return <KeySetup />
  return (
    <>
      {status === 'locked' ? <KeyUnlock /> : <RecoveryKeySection />}
      <DeviceSection />
    </>
  )
}
