import { useCallback, useEffect, useId, useState } from 'react'
import { Plus } from 'lucide-react'

import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import {
  changeHandle,
  createPersona,
  deletePersona,
  listPersonas,
  setPersonaPublic,
} from '#/lib/personas/persona-accounts'
import { handlePattern, portfolioOrigin } from '#/lib/personas/persona'
import type { Persona } from '#/lib/personas/persona'
import { maxNameLength } from '#/lib/profile/profile-api'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { cn } from '#/lib/utils'
import { NewUnlockForm } from '../keys/new-unlock-form'
import { newButtonLook } from '../new-button-look'
import { useNewAccount } from '../new-account-context'
import { NewChoice } from '../new-choice'
import { NewDialog } from '../new-dialog'
import { newFieldLook } from '../new-field-look'
import { ProfileEditDialog } from '../profile/profile-edit-dialog'
import { SettingsSection } from './settings-section'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

/** At most this many accounts for one person. */
const MAX_ACCOUNTS = 5

/** Which window is open, and for which account. */
type AccountWindow =
  | { kind: 'add' }
  | { kind: 'profile'; persona: Persona }
  | { kind: 'handle'; persona: Persona }
  | { kind: 'public'; persona: Persona }
  | { kind: 'delete'; persona: Persona }

const small = 'h-8 px-3 text-n-xs'

/**
 * アカウント: the accounts of this person (up to five), each with its
 * ID, who sees its page, and (not the first) deleting it; adding one.
 * Adding and deleting need the keys open (the account's keys are kept in
 * the vault first).
 */
export function AccountsSettings() {
  const keyring = useKeyring()
  const account = useNewAccount()
  const { syncShelf } = useSealedLibrary()
  const user = keyring.authUserId
  const [personas, setPersonas] = useState<Persona[]>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [open, setOpen] = useState<AccountWindow>()

  const load = useCallback(async () => {
    if (!user) return
    try {
      setPersonas(await listPersonas())
    } catch (cause) {
      setError(errorText(cause))
    }
  }, [user])
  useEffect(() => {
    setPersonas(undefined)
    setOpen(undefined)
    void load()
  }, [load])

  if (keyring.status === 'loading' || keyring.status === 'signed-out' || !user)
    return null
  const lender =
    keyring.status === 'unlocked'
      ? {
          authUserId: user,
          readVault: keyring.readVault,
          currentUnlock: keyring.currentUnlock,
          updateVault: keyring.updateVault,
        }
      : undefined
  // A change that went through closes its window and says so; reading the
  // list again afterwards is the page's own (its failure said here).
  const done = (said: string) => {
    setOpen(undefined)
    setError('')
    setNotice(said)
    void load()
  }
  const full = (personas?.length ?? 0) >= MAX_ACCOUNTS

  return (
    <SettingsSection title={say('accounts')} lead={say('accounts.lead')}>
      {personas ? (
        <ul aria-label={say('accounts.list')} className="mt-3 grid gap-2">
          {personas.map((persona) => (
            <AccountRow
              key={persona.id}
              persona={persona}
              canDelete={!!lender}
              onOpen={(window) => {
                setNotice('')
                setOpen(window)
              }}
            />
          ))}
        </ul>
      ) : (
        !error && (
          <p role="status" className="mt-3 text-n-sm text-n-muted">
            {say('accounts.loading')}
          </p>
        )
      )}
      <p
        role={error ? 'alert' : 'status'}
        className={cn(
          'mt-2 min-h-5 text-n-sm',
          error ? 'text-n-danger' : 'text-n-muted',
        )}
      >
        {error || notice}
      </p>
      <button
        type="button"
        aria-haspopup="dialog"
        disabled={!lender || !personas || full}
        className={newButtonLook('primary', 'mt-1 h-9 gap-1.5 px-4 text-n-sm')}
        onClick={() => {
          setNotice('')
          setOpen({ kind: 'add' })
        }}
      >
        <Plus aria-hidden="true" className="size-4" />
        {say('accounts.add')}
      </button>
      {full && (
        <p className="mt-1.5 text-n-xs text-n-muted">{say('accounts.full')}</p>
      )}
      {keyring.status === 'locked' && (
        <div className="mt-4">
          <p className="text-n-sm text-n-muted">{say('accounts.locked')}</p>
          <NewUnlockForm />
        </div>
      )}
      {keyring.status === 'error' && (
        <p role="alert" className="mt-3 text-n-sm text-n-danger">
          {keyring.error}
        </p>
      )}

      {open?.kind === 'add' && lender && (
        <AddDialog
          onClose={() => setOpen(undefined)}
          onAdd={async (input) => {
            await createPersona(lender, input)
            done(say('accounts.added'))
          }}
        />
      )}
      {open?.kind === 'profile' && (
        <ProfileEditDialog
          persona={open.persona.first ? undefined : open.persona.id}
          onClose={() => setOpen(undefined)}
          onSaved={(whole) => {
            account.reload()
            if (whole) done(say('accounts.saved'))
            else void load()
          }}
        />
      )}
      {open?.kind === 'handle' && (
        <HandleDialog
          persona={open.persona}
          onClose={() => setOpen(undefined)}
          onSave={async (handle) => {
            await changeHandle(user, open.persona.id, handle)
            done(say('accounts.saved'))
          }}
        />
      )}
      {open?.kind === 'public' && (
        <PublicDialog
          persona={open.persona}
          onClose={() => setOpen(undefined)}
          onSave={async (shown) => {
            await setPersonaPublic(user, open.persona.id, shown)
            done(say('accounts.saved'))
            // Its copy is written by the next sync (made private, the
            // server already dropped it).
            if (shown) syncShelf().catch(() => undefined)
          }}
        />
      )}
      {open?.kind === 'delete' && lender && (
        <DeleteDialog
          persona={open.persona}
          onClose={() => setOpen(undefined)}
          onDelete={async () => {
            await deletePersona(lender, open.persona.id)
            done(say('accounts.deleted'))
          }}
        />
      )}
    </SettingsSection>
  )
}

/** One account: its name, ID and public page, and what can be changed. */
function AccountRow({
  persona,
  canDelete,
  onOpen,
}: {
  persona: Persona
  /** Deleting needs the password entered. */
  canDelete: boolean
  onOpen: (open: AccountWindow) => void
}) {
  const url = `${portfolioOrigin}/@${persona.handle}`
  return (
    <li
      aria-label={persona.name}
      className="rounded-xl border border-n-line px-3 py-2.5"
    >
      <p className="font-bold [overflow-wrap:anywhere]">
        {persona.name}
        {persona.first && (
          <span className="ml-2 rounded-full bg-n-surface px-2 py-0.5 text-n-xs font-normal text-n-muted">
            {say('accounts.first')}
          </span>
        )}
        {persona.public && (
          <span className="ml-2 rounded-full bg-n-surface px-2 py-0.5 text-n-xs font-normal text-n-accent">
            {say('accounts.public')}
          </span>
        )}
      </p>
      <p className="text-n-sm text-n-muted">@{persona.handle}</p>
      {persona.public && (
        <a
          className="text-n-xs break-all text-n-accent hover:underline"
          href={url}
          rel="noreferrer"
          target="_blank"
        >
          {url}
        </a>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          aria-haspopup="dialog"
          className={newButtonLook('secondary', small)}
          onClick={() => onOpen({ kind: 'profile', persona })}
        >
          {say('accounts.profile')}
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          className={newButtonLook('secondary', small)}
          onClick={() => onOpen({ kind: 'handle', persona })}
        >
          {say('accounts.handle')}
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          className={newButtonLook('secondary', small)}
          onClick={() => onOpen({ kind: 'public', persona })}
        >
          {say('accounts.public-setting')}
        </button>
        {!persona.first && (
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={!canDelete}
            className={newButtonLook('secondary', cn(small, 'text-n-danger'))}
            onClick={() => onOpen({ kind: 'delete', persona })}
          >
            {say('accounts.delete')}
          </button>
        )}
      </div>
    </li>
  )
}

/** Runs a change, keeping its window open (and shut to closing) meanwhile. */
function useChange() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (change: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try {
      await change()
    } catch (cause) {
      setError(errorText(cause))
      setBusy(false)
    }
  }
  return { busy, error, run }
}

const field = cn(newFieldLook, 'h-10 w-full text-n-sm')

function ErrorLine({ error }: { error: string }) {
  if (!error) return null
  return (
    <p role="alert" className="text-n-sm text-n-danger">
      {error}
    </p>
  )
}

function HandleInput({
  value,
  disabled,
  autoFocus = false,
  onChange,
}: {
  value: string
  disabled: boolean
  autoFocus?: boolean
  onChange: (value: string) => void
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-n-xs font-bold">
        {say('accounts.id')}
      </span>
      <span className="flex items-center gap-1">
        <span aria-hidden="true" className="text-n-muted">
          @
        </span>
        <input
          autoFocus={autoFocus}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          maxLength={20}
          required
          disabled={disabled}
          className={field}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </span>
      <span className="mt-1 block text-n-xs text-n-muted">
        {say('accounts.id-rule')}
      </span>
    </label>
  )
}

function AddDialog({
  onClose,
  onAdd,
}: {
  onClose: () => void
  onAdd: (input: { name: string; handle: string }) => Promise<void>
}) {
  const formId = useId()
  const [name, setName] = useState('')
  const [handle, setHandle] = useState('')
  const change = useChange()
  const valid = name.trim() !== '' && handlePattern.test(handle)
  return (
    <NewDialog
      title={say('accounts.add-title')}
      closable={!change.busy}
      onClose={onClose}
      footer={
        <button
          type="submit"
          form={formId}
          disabled={!valid || change.busy}
          className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
        >
          {change.busy ? say('accounts.adding') : say('accounts.add-save')}
        </button>
      }
    >
      <form
        id={formId}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (valid) void change.run(() => onAdd({ name: name.trim(), handle }))
        }}
      >
        <label className="block">
          <span className="mb-1 block text-n-xs font-bold">
            {say('accounts.name')}
          </span>
          <input
            autoFocus
            required
            maxLength={maxNameLength}
            disabled={change.busy}
            className={field}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <HandleInput
          value={handle}
          disabled={change.busy}
          onChange={setHandle}
        />
        <ErrorLine error={change.error} />
      </form>
    </NewDialog>
  )
}

function HandleDialog({
  persona,
  onClose,
  onSave,
}: {
  persona: Persona
  onClose: () => void
  onSave: (handle: string) => Promise<void>
}) {
  const formId = useId()
  const [handle, setHandle] = useState(persona.handle)
  const change = useChange()
  const valid = handlePattern.test(handle) && handle !== persona.handle
  return (
    <NewDialog
      title={say('accounts.handle-title', { name: persona.name })}
      closable={!change.busy}
      onClose={onClose}
      footer={
        <button
          type="submit"
          form={formId}
          disabled={!valid || change.busy}
          className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
        >
          {change.busy ? say('accounts.saving') : say('accounts.save')}
        </button>
      }
    >
      <form
        id={formId}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (valid) void change.run(() => onSave(handle))
        }}
      >
        <HandleInput
          autoFocus
          value={handle}
          disabled={change.busy}
          onChange={setHandle}
        />
        <ErrorLine error={change.error} />
      </form>
    </NewDialog>
  )
}

type Audience = 'followers' | 'anyone'

/**
 * Who sees the account's page (docs/accounts-design.md 4, A3): accepted
 * followers only, or anyone at portfolio.shizuku86.com/@handle.
 */
function PublicDialog({
  persona,
  onClose,
  onSave,
}: {
  persona: Persona
  onClose: () => void
  onSave: (shown: boolean) => Promise<void>
}) {
  const [audience, setAudience] = useState<Audience>(
    persona.public ? 'anyone' : 'followers',
  )
  const change = useChange()
  const changed = (audience === 'anyone') !== persona.public
  return (
    <NewDialog
      title={say('accounts.public-title', { name: persona.name })}
      closable={!change.busy}
      onClose={onClose}
      footer={
        <button
          type="button"
          disabled={!changed || change.busy}
          className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
          onClick={() => void change.run(() => onSave(audience === 'anyone'))}
        >
          {change.busy ? say('accounts.saving') : say('accounts.save')}
        </button>
      }
    >
      <NewChoice
        legend={say('accounts.audience')}
        disabled={change.busy}
        options={[
          { value: 'followers', label: say('accounts.audience-followers') },
          { value: 'anyone', label: say('accounts.audience-anyone') },
        ]}
        value={audience}
        onChange={setAudience}
      />
      <div className="mt-3 grid gap-2 text-n-sm leading-6">
        <p className="[overflow-wrap:anywhere]">
          {say('accounts.public-anyone', {
            url: `${portfolioOrigin}/@${persona.handle}`,
          })}
        </p>
        <p>
          {say('accounts.public-what', {
            books: persona.first
              ? say('accounts.public-books-first')
              : say('accounts.public-books-other'),
          })}
        </p>
        <p className="text-n-muted">{say('accounts.public-note')}</p>
      </div>
      <div className="mt-3">
        <ErrorLine error={change.error} />
      </div>
    </NewDialog>
  )
}

/** Deleting an account (not the first): asked first, as it cannot be undone. */
function DeleteDialog({
  persona,
  onClose,
  onDelete,
}: {
  persona: Persona
  onClose: () => void
  onDelete: () => Promise<void>
}) {
  const change = useChange()
  return (
    <NewDialog
      title={say('accounts.delete-title', { name: persona.name })}
      closable={!change.busy}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            disabled={change.busy}
            className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
            onClick={onClose}
          >
            {say('accounts.cancel')}
          </button>
          <button
            type="button"
            disabled={change.busy}
            className={newButtonLook(
              'primary',
              'h-9 bg-n-danger px-4 text-n-sm',
            )}
            onClick={() => void change.run(onDelete)}
          >
            {change.busy
              ? say('accounts.deleting')
              : say('accounts.delete-confirm')}
          </button>
        </>
      }
    >
      <p className="text-n-sm">{say('accounts.delete-body')}</p>
      <div className="mt-3">
        <ErrorLine error={change.error} />
      </div>
    </NewDialog>
  )
}
