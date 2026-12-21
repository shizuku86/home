import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'

import { textOf } from '#/lib/text/text'
import keyFormsText from '#/text/key-forms.gen'

const say = textOf(keyFormsText)
/**
 * Whether this device keeps the opened keys between visits (on by
 * default). Worded as asking for the password or not: that is what the
 * user sees of it.
 */
export function DeviceSection() {
  const keyring = useKeyring()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  async function run(hold: boolean, done: string) {
    setBusy(true)
    setMessage(undefined)
    try {
      await keyring.setHolding(hold)
      setMessage(done)
    } catch (cause) {
      setMessage(errorText(cause))
    }
    setBusy(false)
  }
  return (
    <section className="mt-4 rounded-2xl border p-6">
      <h2 className="font-semibold">{say('device-section.h2')}</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        {say('device-section.p')}
      </p>
      <p className="mt-3 text-sm" data-testid="holding-state">
        {keyring.holding
          ? say('device-section.p-2')
          : say('device-section.p-3')}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={busy || keyring.holding || keyring.status !== 'unlocked'}
          onClick={() => void run(true, say('device-section.p-2'))}
        >
          {say('device-section.button')}
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void run(false, say('device-section.p-3'))}
        >
          {say('device-section.button-2')}
        </Button>
      </div>
      {message && (
        <p role="status" className="mt-4 text-sm">
          {message}
        </p>
      )}
    </section>
  )
}
