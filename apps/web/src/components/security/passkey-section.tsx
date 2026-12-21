import { useState } from 'react'
import { KeyRound, Pencil, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '#/components/confirm-dialog'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { defaultPasskeyName } from './default-passkey-name'
import { PasskeyNameDialog } from './passkey-name-dialog'

import { textOf } from '#/lib/text/text'
import securityText from '#/text/security.gen'

const say = textOf(securityText)
/** The passkey being named: one just added, or one being renamed. */
interface Naming {
  id: string
  isNew: boolean
}

/** The user's passkeys: added, renamed and deleted here. */
export function PasskeySection() {
  const passkeys = authClient.useListPasskeys()
  const [message, setMessage] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [naming, setNaming] = useState<Naming>()
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string>()
  const [toDelete, setToDelete] = useState<{ id: string; name: string }>()
  const [deleteError, setDeleteError] = useState<string>()

  async function addPasskey() {
    setBusy(true)
    setMessage(undefined)
    // PRF enabled from the start, so this passkey can open the keys too
    // (docs/e2ee-design.md 2.6).
    const result = await authClient.passkey.addPasskey({
      extensions: { prf: {} },
    } as Parameters<typeof authClient.passkey.addPasskey>[0])
    setBusy(false)
    if (result.error) {
      setMessage(say('passkey-section.set-message'))
      return
    }
    setName(defaultPasskeyName())
    setNameError(undefined)
    setNaming({ id: result.data.id, isNew: true })
  }

  function rename(id: string, current: string | null | undefined) {
    setName(current || 'Passkey')
    setNameError(undefined)
    setMessage(undefined)
    setNaming({ id, isNew: false })
  }

  async function saveName() {
    const trimmed = name.trim()
    if (!trimmed || !naming) return
    setBusy(true)
    setNameError(undefined)
    const result = await authClient.passkey.updatePasskey({
      id: naming.id,
      name: trimmed,
    })
    setBusy(false)
    if (result.error) {
      setNameError(say('passkey-section.set-name-error'))
      return
    }
    setNaming(undefined)
    setName('')
    setMessage(
      naming.isNew
        ? say('passkey-section.set-message-2')
        : say('passkey-section.set-message-3'),
    )
  }

  function closeNaming() {
    // A new passkey keeps the name it was given by default.
    if (naming?.isNew) setMessage(say('passkey-section.set-message-4'))
    setNaming(undefined)
  }

  async function remove(id: string) {
    setBusy(true)
    setDeleteError(undefined)
    const result = await authClient.passkey.deletePasskey({ id })
    setBusy(false)
    if (result.error) {
      setDeleteError(say('passkey-section.set-delete-error'))
      return
    }
    setToDelete(undefined)
    setMessage(say('passkey-section.set-message-5'))
  }

  return (
    <section className="mt-4 rounded-2xl border p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold">Passkey</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {say('passkey-section.p')}
          </p>
        </div>
        <Button
          className="shrink-0"
          disabled={busy}
          onClick={() => void addPasskey()}
        >
          <KeyRound />
          {say('passkey-section.button')}
        </Button>
      </div>
      <ul className="mt-5 space-y-2">
        {passkeys.data?.map((passkey) => {
          const shown = passkey.name || 'Passkey'
          return (
            <li
              className="flex items-center justify-between rounded-lg bg-muted px-4 py-3 text-sm"
              key={passkey.id}
            >
              <span>{shown}</span>
              <span className="flex items-center gap-1">
                <Button
                  aria-label={say('passkey-section.aria-label', { shown })}
                  disabled={busy}
                  size="icon"
                  variant="ghost"
                  onClick={() => rename(passkey.id, passkey.name)}
                >
                  <Pencil />
                </Button>
                <Button
                  aria-label={say('passkey-section.aria-label-2', { shown })}
                  disabled={busy}
                  size="icon"
                  variant="ghost"
                  onClick={() => {
                    setDeleteError(undefined)
                    setToDelete({ id: passkey.id, name: shown })
                  }}
                >
                  <Trash2 />
                </Button>
              </span>
            </li>
          )
        })}
        {!passkeys.isPending && !passkeys.data?.length && (
          <li className="text-sm text-muted-foreground">
            {say('passkey-section.li')}
          </li>
        )}
      </ul>
      {message && (
        <p className="mt-4 text-sm" role="status">
          {message}
        </p>
      )}
      <PasskeyNameDialog
        busy={busy}
        error={nameError}
        name={name}
        open={naming !== undefined}
        onClose={closeNaming}
        onNameChange={setName}
        onSave={() => void saveName()}
      />
      <ConfirmDialog
        confirmLabel={say('passkey-section.confirm-label')}
        error={deleteError}
        open={toDelete !== undefined}
        title={say('passkey-section.title')}
        working={busy}
        workingLabel={say('passkey-section.working-label')}
        onClose={() => setToDelete(undefined)}
        onConfirm={() => {
          if (toDelete) void remove(toDelete.id)
        }}
      >
        {say('passkey-section.confirm-dialog')}
        {toDelete?.name}
        {say('passkey-section.confirm-dialog-2')}
      </ConfirmDialog>
    </section>
  )
}
