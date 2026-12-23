import { useEffect, useId, useRef, useState } from 'react'

import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import { loginFor } from '#/lib/login/password-login'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'
import { newFieldLook } from '../new-field-look'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

// The keys behind the encryption, where they are not open yet
// (docs/e2ee-design.md stage 2): made, recovered, or read again. The words
// stay plain: no "keys" on screen.

const field = cn(newFieldLook, 'h-10 w-full text-n-sm')

/**
 * パスワードを忘れた: a window asking for the key kept for it and the
 * password now set. Its own window, so the form behind never changes its
 * buttons; it cannot be closed while checking.
 */
export function KeysRecovery() {
  const keyring = useKeyring()
  const formId = useId()
  const [open, setOpen] = useState(false)
  const [recoveryKey, setRecoveryKey] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const close = () => {
    setRecoveryKey('')
    setPassword('')
    setError('')
    setOpen(false)
  }
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className={newButtonLook('secondary', 'mt-3 h-9 px-4 text-n-sm')}
        onClick={() => setOpen(true)}
      >
        {say('keys.forgot')}
      </button>
      {open && (
        <NewDialog
          title={say('keys.forgot-title')}
          description={say('keys.forgot-description')}
          closable={!busy}
          onClose={close}
          footer={
            <button
              type="submit"
              form={formId}
              disabled={busy}
              className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
            >
              {busy ? say('keys.checking') : say('keys.forgot-send')}
            </button>
          }
        >
          <form
            id={formId}
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              setBusy(true)
              setError('')
              // Opened: the page behind changes, and this window with it.
              keyring.recover(recoveryKey, password).catch((cause: unknown) => {
                setError(errorText(cause))
                setBusy(false)
              })
            }}
          >
            <label className="block">
              <span className="mb-1 block text-n-xs font-bold">
                {say('keys.forgot-key')}
              </span>
              <input
                required
                autoComplete="off"
                className={cn(field, 'font-mono')}
                value={recoveryKey}
                onChange={(event) => setRecoveryKey(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-n-xs font-bold">
                {say('keys.forgot-password')}
              </span>
              <input
                required
                type="password"
                autoComplete="current-password"
                className={field}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            {error && (
              <p role="alert" className="text-n-sm text-n-danger">
                {error}
              </p>
            )}
          </form>
        </NewDialog>
      )}
    </>
  )
}

/**
 * Makes the keys. Right after a password login in this tab nothing is
 * asked; otherwise the login password, once.
 */
export function KeysSetup() {
  const keyring = useKeyring()
  const userId = keyring.authUserId
  const known = userId ? loginFor(userId) !== undefined : false
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(known)
  const [error, setError] = useState('')
  const started = useRef(false)
  const setup = async (value?: string) => {
    // Checking a typed password remembers it, which makes the login
    // known: the effect below must not make the keys a second time.
    started.current = true
    setBusy(true)
    setError('')
    try {
      // The recovery key is made later, if wanted.
      await (await keyring.prepareSetup(value)).commit()
    } catch (cause) {
      setError(errorText(cause))
      setBusy(false)
    }
  }
  const setupRef = useRef(setup)
  setupRef.current = setup
  useEffect(() => {
    if (!known || started.current) return
    started.current = true
    void setupRef.current()
  }, [known])
  if (known && busy)
    return (
      <p role="status" className="mt-3 text-n-sm text-n-muted">
        {say('keys.setup-preparing')}
      </p>
    )
  return (
    <form
      className="mt-3 grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        void setup(password)
      }}
    >
      <label className="block">
        <span className="mb-1 block text-n-xs font-bold">
          {say('keys.password')}
        </span>
        <input
          required
          type="password"
          autoComplete="current-password"
          className={field}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="text-n-sm text-n-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className={newButtonLook(
          'primary',
          'h-9 justify-self-start px-4 text-n-sm',
        )}
      >
        {busy ? say('keys.checking') : say('keys.send')}
      </button>
    </form>
  )
}

/** The keys could not be read: why, and もう一度確認する. */
export function KeysError() {
  const keyring = useKeyring()
  return (
    <>
      <p role="alert" className="mt-2 text-n-sm text-n-danger">
        {keyring.error}
      </p>
      <button
        type="button"
        className={newButtonLook('secondary', 'mt-3 h-9 px-4 text-n-sm')}
        onClick={() => void keyring.refresh()}
      >
        {say('keys.error-retry')}
      </button>
    </>
  )
}
