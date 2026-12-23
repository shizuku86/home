import { useId, useState } from 'react'
import { KeyRound, Pencil, Trash2 } from 'lucide-react'

import { defaultPasskeyName } from '#/components/security/default-passkey-name'
import { authClient } from '#/lib/auth-client'
import { cn } from '#/lib/utils'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'
import { newFieldLook } from '../new-field-look'
import { SettingsSection } from './settings-section'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

/** The passkey being named: one just added, or one being renamed. */
interface Naming {
  id: string
  isNew: boolean
}

const iconButton =
  'flex size-9 items-center justify-center rounded-full text-n-muted hover:bg-n-surface hover:text-n-ink focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-50'

/** The passkeys: added, renamed and deleted here (each in its own window). */
export function PasskeySettings() {
  const passkeys = authClient.useListPasskeys()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)
  const [naming, setNaming] = useState<Naming>()
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState('')
  const [toDelete, setToDelete] = useState<{ id: string; name: string }>()
  const [deleteError, setDeleteError] = useState('')
  const tell = (text: string, isError = false) => {
    setMessage(text)
    setFailed(isError)
  }

  const add = async () => {
    setBusy(true)
    tell('')
    // PRF enabled from the start, so this passkey can open the keys too
    // (docs/e2ee-design.md 2.6).
    const result = await authClient.passkey.addPasskey({
      extensions: { prf: {} },
    } as Parameters<typeof authClient.passkey.addPasskey>[0])
    setBusy(false)
    if (result.error) {
      tell(say('passkey.add-failed'), true)
      return
    }
    setName(defaultPasskeyName())
    setNameError('')
    setNaming({ id: result.data.id, isNew: true })
  }

  const saveName = async () => {
    const trimmed = name.trim()
    if (!trimmed || !naming) return
    setBusy(true)
    setNameError('')
    const result = await authClient.passkey.updatePasskey({
      id: naming.id,
      name: trimmed,
    })
    setBusy(false)
    if (result.error) {
      setNameError(say('passkey.name-failed'))
      return
    }
    setNaming(undefined)
    tell(naming.isNew ? say('passkey.added') : say('passkey.renamed'))
  }

  const closeNaming = () => {
    // A new passkey keeps the name it was given by default.
    if (naming?.isNew) tell(say('passkey.added-default'))
    setNaming(undefined)
  }

  const remove = async () => {
    if (!toDelete) return
    setBusy(true)
    setDeleteError('')
    const result = await authClient.passkey.deletePasskey({ id: toDelete.id })
    setBusy(false)
    if (result.error) {
      setDeleteError(say('passkey.remove-failed'))
      return
    }
    setToDelete(undefined)
    tell(say('passkey.removed'))
  }

  return (
    <SettingsSection title={say('passkey')} lead={say('passkey.lead')}>
      <button
        type="button"
        disabled={busy}
        className={newButtonLook('primary', 'mt-3 h-9 gap-1.5 px-4 text-n-sm')}
        onClick={() => void add()}
      >
        <KeyRound aria-hidden="true" className="size-4" />
        {say('passkey.add')}
      </button>
      <ul aria-label={say('passkey.list')} className="mt-3 grid gap-1">
        {passkeys.data?.map((passkey) => {
          const shown = passkey.name || say('passkey')
          return (
            <li
              key={passkey.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-n-line py-1 pr-1 pl-3 text-n-sm"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">{shown}</span>
              <span className="flex shrink-0 items-center">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={say('passkey.rename', { name: shown })}
                  disabled={busy}
                  className={iconButton}
                  onClick={() => {
                    setName(passkey.name || shown)
                    setNameError('')
                    tell('')
                    setNaming({ id: passkey.id, isNew: false })
                  }}
                >
                  <Pencil aria-hidden="true" className="size-4" />
                </button>
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label={say('passkey.remove', { name: shown })}
                  disabled={busy}
                  className={iconButton}
                  onClick={() => {
                    setDeleteError('')
                    setToDelete({ id: passkey.id, name: shown })
                  }}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </button>
              </span>
            </li>
          )
        })}
        {!passkeys.isPending && !passkeys.data?.length && (
          <li className="text-n-sm text-n-muted">{say('passkey.none')}</li>
        )}
      </ul>
      <p
        role={failed ? 'alert' : 'status'}
        className={cn(
          'mt-2 min-h-5 text-n-sm',
          failed ? 'text-n-danger' : 'text-n-muted',
        )}
      >
        {message}
      </p>
      {naming && (
        <NameDialog
          name={name}
          busy={busy}
          error={nameError}
          onNameChange={setName}
          onSave={() => void saveName()}
          onClose={closeNaming}
        />
      )}
      {toDelete && (
        <NewDialog
          title={say('passkey.remove-title')}
          closable={!busy}
          onClose={() => setToDelete(undefined)}
          footer={
            <>
              <button
                type="button"
                disabled={busy}
                className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
                onClick={() => setToDelete(undefined)}
              >
                {say('cancel')}
              </button>
              <button
                type="button"
                disabled={busy}
                className={newButtonLook(
                  'primary',
                  'h-9 gap-1.5 bg-n-danger px-4 text-n-sm',
                )}
                onClick={() => void remove()}
              >
                <Trash2 aria-hidden="true" className="size-4" />
                {busy ? say('passkey.removing') : say('passkey.remove-confirm')}
              </button>
            </>
          }
        >
          <p className="text-n-sm">
            {say('passkey.remove-body', { name: toDelete.name })}
          </p>
          {deleteError && (
            <p role="alert" className="mt-3 text-n-sm text-n-danger">
              {deleteError}
            </p>
          )}
        </NewDialog>
      )}
    </SettingsSection>
  )
}

/** Names a passkey; closing keeps the name it had; not while saving. */
function NameDialog({
  name,
  busy,
  error,
  onNameChange,
  onSave,
  onClose,
}: {
  name: string
  busy: boolean
  error: string
  onNameChange: (name: string) => void
  onSave: () => void
  onClose: () => void
}) {
  const formId = useId()
  return (
    <NewDialog
      title={say('passkey.name-title')}
      description={say('passkey.name-description')}
      closable={!busy}
      onClose={onClose}
      footer={
        <button
          type="submit"
          form={formId}
          disabled={busy || !name.trim()}
          className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
        >
          {say('passkey.name-save')}
        </button>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault()
          onSave()
        }}
      >
        <label className="block">
          <span className="mb-1 block text-n-xs font-bold">
            {say('passkey.name')}
          </span>
          <input
            autoFocus
            maxLength={64}
            disabled={busy}
            placeholder={say('passkey.name-placeholder')}
            className={cn(newFieldLook, 'h-10 w-full text-n-sm')}
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="mt-3 text-n-sm text-n-danger">
            {error}
          </p>
        )}
      </form>
    </NewDialog>
  )
}
