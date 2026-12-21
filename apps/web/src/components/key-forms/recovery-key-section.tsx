import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '#/components/ui/button'
import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import type { PendingSecret } from '#/lib/keys/keyring-types'

import { textOf } from '#/lib/text/text'
import keyFormsText from '#/text/key-forms.gen'

const say = textOf(keyFormsText)
/**
 * Makes a new key for a forgotten password, shows it once with a copy
 * button, and saves it when the user says it is kept.
 */
export function RecoveryKeySection() {
  const keyring = useKeyring()
  const [pending, setPending] = useState<PendingSecret>()
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setMessage(undefined)
    try {
      await action()
    } catch (cause) {
      setMessage(errorText(cause))
    }
    setBusy(false)
  }
  return (
    <section className="mt-4 rounded-2xl border p-6">
      <h2 className="font-semibold">{say('recovery-dialog.label')}</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        {say('recovery-key-section.p')}
      </p>
      {pending ? (
        <>
          <div className="mt-4 flex items-center gap-2">
            <p
              data-testid="recovery-key"
              className="min-w-0 flex-1 rounded-lg bg-muted px-3 py-2 font-mono tracking-wider break-all select-all"
            >
              {pending.recoveryKey}
            </p>
            <Button
              variant="outline"
              onClick={() => {
                void navigator.clipboard
                  .writeText(pending.recoveryKey)
                  .then(() => {
                    setCopied(true)
                  })
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied
                ? say('recovery-key-section.button')
                : say('recovery-key-section.button-2')}
            </Button>
          </div>
          <Button
            className="mt-4"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await pending.commit()
                setPending(undefined)
                setMessage(say('recovery-key-section.set-message'))
              })
            }
          >
            {busy
              ? say('recovery-key-section.button-3')
              : say('recovery-key-section.button-4')}
          </Button>
        </>
      ) : (
        <Button
          className="mt-4"
          variant="outline"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              setCopied(false)
              setPending(await keyring.prepareNewRecoveryKey())
            })
          }
        >
          {say('recovery-key-section.button-5')}
        </Button>
      )}
      {message && (
        <p role="status" className="mt-4 text-sm">
          {message}
        </p>
      )}
    </section>
  )
}
