import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { BackLink } from '#/components/back-link'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { PageLoading } from '#/components/loading'
import { ShelfSettingsSection } from '#/components/shelf-settings/shelf-settings-section'
import { SignInRequired } from '#/components/sign-in-required'
import { errorText } from '#/lib/error-text'
import { useKeyring } from '#/lib/keys/keyring-context'
import { listPersonas } from '#/lib/personas/persona-accounts'
import type { Persona } from '#/lib/personas/persona'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import settingsText from '#/text/settings.gen'

const say = textOf(settingsText)
// How each account shows its shelf to others (its followers, and anyone
// on its public page): only the rated books, and how it opens.

export const Route = createFileRoute('/old/settings/shelf')({
  component: ShelfSettingsPage,
})

function ShelfSettingsPage() {
  const keyring = useKeyring()
  if (keyring.status === 'loading')
    return <PageLoading label={say('settings-index.label')} />
  if (keyring.status === 'signed-out') return <SignInRequired />
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <BackLink to="/old/settings">{say('back')}</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">
        {say('settings-shelf.h1')}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {say('settings-shelf.p')}
      </p>
      {keyring.status === 'error' && (
        <FormAlert className="mt-6" message={keyring.error} />
      )}
      {keyring.status === 'locked' && <KeyUnlock />}
      {keyring.status === 'unlocked' && <Accounts />}
    </main>
  )
}

function Accounts() {
  const [personas, setPersonas] = useState<Persona[]>()
  const [message, setMessage] = useState<string>()
  useEffect(() => {
    let current = true
    listPersonas()
      .then((list) => {
        if (current) setPersonas(list)
      })
      .catch((cause: unknown) => {
        if (current) setMessage(errorText(cause))
      })
    return () => {
      current = false
    }
  }, [])
  if (message) return <FormAlert className="mt-6" message={message} />
  if (!personas) return <PageLoading label={say('settings-profile.label')} />
  return (
    <div className="mt-8 grid gap-6">
      {personas.map((persona) => (
        <ShelfSettingsSection key={persona.id} persona={persona} />
      ))}
    </div>
  )
}
