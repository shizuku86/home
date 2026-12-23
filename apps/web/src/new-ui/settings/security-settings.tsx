import { useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Check, Copy, LogOut } from 'lucide-react'

import { authClient } from '#/lib/auth-client'
import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import type { PendingSecret } from '#/lib/keys/keyring-types'
import { signOut } from '#/lib/sign-out'
import { NewUnlockForm } from '../keys/new-unlock-form'
import { newButtonLook } from '../new-button-look'
import { NewChoice } from '../new-choice'
import { NewDialog } from '../new-dialog'
import { KeysError, KeysRecovery, KeysSetup } from './key-states'
import { PasskeySettings } from './passkey-settings'
import { SettingsSection } from './settings-section'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

/**
 * セキュリティ: the account and ログアウト, whether this device asks for
 * the password, the key for a forgotten password, and the passkeys.
 */
export function SecuritySettings() {
  return (
    <>
      <AccountPart />
      <KeysParts />
      <PasskeySettings />
    </>
  )
}

function AccountPart() {
  const session = authClient.useSession()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const leave = async () => {
    setBusy(true)
    await signOut()
    await navigate({ to: '/login' })
  }
  return (
    <SettingsSection title={say('account')}>
      <p className="mt-1 text-n-sm [overflow-wrap:anywhere]">
        {session.data?.user.email}
      </p>
      <button
        type="button"
        disabled={busy || !session.data}
        className={newButtonLook(
          'secondary',
          'mt-3 h-9 gap-1.5 px-4 text-n-sm',
        )}
        onClick={() => void leave()}
      >
        <LogOut aria-hidden="true" className="size-4" />
        {say('sign-out')}
      </button>
      <p className="mt-1.5 text-n-xs text-n-muted">{say('sign-out.note')}</p>
    </SettingsSection>
  )
}

/** This device and the recovery key: only once the keys are open. */
function KeysParts() {
  const keyring = useKeyring()
  // A refresh (after saving a new key, say) passes through 'loading':
  // what was there stays, so its message does too.
  const last = useRef(keyring.status)
  if (keyring.status !== 'loading') last.current = keyring.status
  const status = keyring.status === 'loading' ? last.current : keyring.status
  if (status === 'loading' || status === 'signed-out') return null
  if (status === 'locked')
    return (
      <SettingsSection title={say('device')} lead={say('keys.locked')}>
        <NewUnlockForm />
        <KeysRecovery />
      </SettingsSection>
    )
  if (status === 'not-set-up')
    return (
      <SettingsSection title={say('keys.setup')} lead={say('keys.setup-lead')}>
        <KeysSetup />
      </SettingsSection>
    )
  if (status === 'error')
    return (
      <SettingsSection title={say('device')}>
        <KeysError />
      </SettingsSection>
    )
  return (
    <>
      <DevicePart />
      <RecoveryPart />
    </>
  )
}

/** Whether this device keeps the opened keys between visits. */
function DevicePart() {
  const keyring = useKeyring()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const choose = async (hold: boolean) => {
    if (hold === keyring.holding) return
    setBusy(true)
    setError('')
    try {
      await keyring.setHolding(hold)
    } catch (cause) {
      setError(errorText(cause))
    }
    setBusy(false)
  }
  return (
    <SettingsSection title={say('device')} lead={say('device.lead')}>
      <NewChoice
        className="mt-3"
        legend={say('device.choice')}
        disabled={busy}
        options={[
          { value: 'hold', label: say('device.hold') },
          { value: 'ask', label: say('device.ask') },
        ]}
        value={keyring.holding ? 'hold' : 'ask'}
        onChange={(value) => void choose(value === 'hold')}
      />
      <p
        role={error ? 'alert' : 'status'}
        data-testid="holding-state"
        className={`mt-2 text-n-sm ${error ? 'text-n-danger' : 'text-n-muted'}`}
      >
        {error || (keyring.holding ? say('device.held') : say('device.asking'))}
      </p>
    </SettingsSection>
  )
}

/**
 * キーを作る opens a window with the new key; it is saved only by
 * 控えました, and thrown away when the window closes otherwise.
 */
function RecoveryPart() {
  const keyring = useKeyring()
  const [pending, setPending] = useState<PendingSecret>()
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const make = async () => {
    setBusy(true)
    setMessage('')
    setError('')
    try {
      setCopied(false)
      setPending(await keyring.prepareNewRecoveryKey())
    } catch (cause) {
      setError(errorText(cause))
    }
    setBusy(false)
  }
  const save = async () => {
    if (!pending) return
    setBusy(true)
    setError('')
    try {
      await pending.commit()
      setPending(undefined)
      setMessage(say('recovery.saved'))
    } catch (cause) {
      setError(errorText(cause))
    }
    setBusy(false)
  }
  return (
    <SettingsSection title={say('recovery')} lead={say('recovery.lead')}>
      <button
        type="button"
        aria-haspopup="dialog"
        disabled={busy}
        className={newButtonLook('secondary', 'mt-3 h-9 px-4 text-n-sm')}
        onClick={() => void make()}
      >
        {say('recovery.make')}
      </button>
      <p
        role={error && !pending ? 'alert' : 'status'}
        className={`mt-2 min-h-5 text-n-sm ${error && !pending ? 'text-n-danger' : 'text-n-muted'}`}
      >
        {pending ? '' : error || message}
      </p>
      {pending && (
        <NewDialog
          title={say('recovery.title')}
          description={say('recovery.note')}
          closable={!busy}
          onClose={() => setPending(undefined)}
          footer={
            <>
              <button
                type="button"
                disabled={busy}
                className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
                onClick={() => setPending(undefined)}
              >
                {say('cancel')}
              </button>
              <button
                type="button"
                disabled={busy}
                className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
                onClick={() => void save()}
              >
                {busy ? say('recovery.saving') : say('recovery.save')}
              </button>
            </>
          }
        >
          <div className="flex items-center gap-2">
            <p
              data-testid="recovery-key"
              className="min-w-0 flex-1 rounded-lg bg-n-surface px-3 py-2 font-mono tracking-wider break-all select-all"
            >
              {pending.recoveryKey}
            </p>
            <button
              type="button"
              className={newButtonLook(
                'secondary',
                'h-9 gap-1.5 px-4 text-n-sm',
              )}
              onClick={() =>
                void navigator.clipboard
                  .writeText(pending.recoveryKey)
                  .then(() => setCopied(true))
              }
            >
              {copied ? (
                <Check aria-hidden="true" className="size-4" />
              ) : (
                <Copy aria-hidden="true" className="size-4" />
              )}
              {copied ? say('recovery.copied') : say('recovery.copy')}
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-n-sm text-n-danger">
              {error}
            </p>
          )}
        </NewDialog>
      )}
    </SettingsSection>
  )
}
