import { createFileRoute } from '@tanstack/react-router'

import { BackLink } from '#/components/back-link'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { ListDefaultsSection } from '#/components/list-defaults/list-defaults-section'
import { PageLoading } from '#/components/loading'
import { SignInRequired } from '#/components/sign-in-required'
import { useKeyring } from '#/lib/keys/keyring-context'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import settingsText from '#/text/settings.gen'

const say = textOf(settingsText)
// How the lists of the library open, chosen by each user and kept
// encrypted with their keys, so every device shows them the same way.

export const Route = createFileRoute('/old/settings/library')({
  component: LibraryViewSettings,
})

function LibraryViewSettings() {
  const keyring = useKeyring()
  if (keyring.status === 'loading')
    return <PageLoading label={say('settings-index.label')} />
  if (keyring.status === 'signed-out') return <SignInRequired />
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <BackLink to="/old/settings">{say('back')}</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">
        {say('settings-library.h1')}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {say('settings-library.p')}
      </p>
      {keyring.status === 'error' && (
        <FormAlert className="mt-6" message={keyring.error} />
      )}
      {keyring.status === 'locked' && <KeyUnlock />}
      {keyring.status === 'unlocked' && (
        <div className="mt-8 grid gap-6">
          <ListDefaultsSection
            kind="books"
            note={say('settings-library.note')}
            title={say('settings-library.title')}
          />
          <ListDefaultsSection
            kind="magazines"
            title={say('settings-library.title-2')}
          />
        </div>
      )}
    </main>
  )
}
