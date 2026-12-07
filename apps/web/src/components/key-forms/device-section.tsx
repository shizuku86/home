import { useState } from 'react'
import { Button } from '#/components/ui/button'
import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'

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
      <h2 className="font-semibold">この端末</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">
        共用の端末では「毎回聞く」にしてください。ログアウトすると、この端末からは消えます。
      </p>
      <p className="mt-3 text-sm" data-testid="holding-state">
        {keyring.holding
          ? '次からはパスワードを聞きません。'
          : '開くたびにパスワードを聞きます。'}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={busy || keyring.holding || keyring.status !== 'unlocked'}
          onClick={() => void run(true, '次からはパスワードを聞きません。')}
        >
          聞かない
        </Button>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void run(false, '開くたびにパスワードを聞きます。')}
        >
          毎回聞く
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
