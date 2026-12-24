import { createFileRoute } from '@tanstack/react-router'
import { SignInRequired } from '#/components/sign-in-required'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { PageLoading } from '#/components/loading'
import { AccountSwitcher } from '#/components/people/account-switcher'
import { AddedShelfNote } from '#/components/people/added-shelf-note'
import { OwnShelfSettings } from '#/components/people/own-shelf-settings'
import { PeopleList } from '#/components/people/people-list'
import { useKeyring } from '#/lib/keys/keyring-context'
import { accountUnchecked, useActingAccount } from '#/lib/acting-account'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import peopleText from '#/text/people.gen'

const say = textOf(peopleText)
// Everyone, and who follows whom (docs/e2ee-design.md 4.9).

export const Route = createFileRoute('/old/people')({ component: People })

function People() {
  const keyring = useKeyring()
  if (keyring.status === 'loading')
    return <PageLoading label={say('people.label')} />
  if (keyring.status === 'signed-out') return <SignInRequired />
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">
        {say('people.h1')}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">{say('people.p')}</p>
      {keyring.status === 'error' && (
        <FormAlert className="mt-6" message={keyring.error} />
      )}
      {keyring.status === 'locked' && <KeyUnlock />}
      {keyring.status === 'unlocked' && <Unlocked />}
    </main>
  )
}

function Unlocked() {
  const account = useActingAccount()
  return (
    <>
      <AccountSwitcher account={account} />
      <FormAlert
        className="mt-6"
        message={account.failed ? accountUnchecked() : undefined}
      />
      {account.acting ? <AddedShelfNote /> : <OwnShelfSettings />}
      {/* Another account starts afresh: nothing of the last one shows. */}
      <PeopleList
        key={account.viewer}
        persona={account.acting}
        store={account.store}
        viewer={account.viewer}
      />
    </>
  )
}
