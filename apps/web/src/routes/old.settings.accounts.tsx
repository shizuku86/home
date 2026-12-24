import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'

import { errorText } from '#/lib/error-text'
import { AccountRow } from '#/components/accounts/account-row'
import type { AccountWindow } from '#/components/accounts/account-row'
import { AddAccountDialog } from '#/components/accounts/add-account-dialog'
import { DeleteAccountDialog } from '#/components/accounts/delete-account-dialog'
import { HandleDialog } from '#/components/accounts/handle-dialog'
import { PublicDialog } from '#/components/accounts/public-dialog'
import { BackLink } from '#/components/back-link'
import { SignInRequired } from '#/components/sign-in-required'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { useKeyring } from '#/lib/keys/keyring-context'
import {
  changeHandle,
  createPersona,
  deletePersona,
  listPersonas,
  setPersonaPublic,
} from '#/lib/personas/persona-accounts'
import type { Persona } from '#/lib/personas/persona'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import settingsText from '#/text/settings.gen'

const say = textOf(settingsText)
export const Route = createFileRoute('/old/settings/accounts')({
  component: Accounts,
})

function Accounts() {
  const keyring = useKeyring()
  const { syncShelf } = useSealedLibrary()
  const user = keyring.authUserId
  const [personas, setPersonas] = useState<Persona[]>()
  const [message, setMessage] = useState<string>()
  const [open, setOpen] = useState<AccountWindow>()

  const load = useCallback(async () => {
    if (!user) return
    try {
      setPersonas(await listPersonas())
    } catch (cause) {
      setMessage(errorText(cause))
    }
  }, [user])
  useEffect(() => {
    void load()
  }, [load])

  if (keyring.status === 'loading')
    return <PageLoading label={say('settings-index.label')} />
  if (keyring.status === 'signed-out' || !user) return <SignInRequired />

  const lender =
    keyring.status === 'unlocked'
      ? {
          authUserId: user,
          readVault: keyring.readVault,
          currentUnlock: keyring.currentUnlock,
          updateVault: keyring.updateVault,
        }
      : undefined
  // A change that went through closes its window; reading the list again
  // afterwards is the page's own business (its failure shown on the page).
  const reload = () => {
    setMessage(undefined)
    void load()
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <BackLink to="/old/settings">{say('back')}</BackLink>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">
        {say('settings-accounts.h1')}
      </h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        {say('settings-accounts.p')}
      </p>

      <FormAlert className="mt-4" message={message} />

      {!personas ? (
        <PageLoading label={say('settings-accounts.label')} />
      ) : (
        <ul
          className="mt-6 divide-y rounded-2xl border"
          aria-label={say('settings-accounts.h1')}
        >
          {personas.map((persona) => (
            <AccountRow
              canDelete={!!lender}
              key={persona.id}
              persona={persona}
              onOpen={setOpen}
            />
          ))}
        </ul>
      )}

      <section className="mt-6">
        {keyring.status === 'locked' && (
          <>
            <p className="text-sm text-muted-foreground">
              {say('settings-accounts.p-2')}
            </p>
            <KeyUnlock />
          </>
        )}
        {keyring.status === 'error' && <FormAlert message={keyring.error} />}
        <Button
          className="mt-2"
          disabled={!lender || (personas?.length ?? 0) >= 5}
          onClick={() => setOpen({ kind: 'add' })}
        >
          <Plus />
          {say('settings-accounts.button')}
        </Button>
      </section>

      {lender && (
        <AddAccountDialog
          open={open?.kind === 'add'}
          onClose={() => setOpen(undefined)}
          onAdd={async (input) => {
            await createPersona(lender, input)
            reload()
          }}
        />
      )}
      <PublicDialog
        persona={open?.kind === 'public' ? open.persona : undefined}
        onClose={() => setOpen(undefined)}
        onSave={async (persona, shown) => {
          await setPersonaPublic(user, persona.id, shown)
          reload()
          // Its copy is written by the next sync (made private, the server
          // already dropped it).
          if (shown) syncShelf().catch(() => undefined)
        }}
      />
      <HandleDialog
        persona={open?.kind === 'handle' ? open.persona : undefined}
        onClose={() => setOpen(undefined)}
        onSave={async (persona, handle) => {
          await changeHandle(user, persona.id, handle)
          reload()
        }}
      />
      {lender && (
        <DeleteAccountDialog
          persona={open?.kind === 'delete' ? open.persona : undefined}
          onClose={() => setOpen(undefined)}
          onDelete={async (persona) => {
            await deletePersona(lender, persona.id)
            reload()
          }}
        />
      )}
    </main>
  )
}
