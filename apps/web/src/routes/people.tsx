import { createFileRoute } from '@tanstack/react-router'
import { SignInRequired } from '#/components/sign-in-required'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { PageLoading } from '#/components/loading'
import { AccountSwitcher } from '#/components/people/account-switcher'
import { AddedShelfNote } from '#/components/people/added-shelf-note'
import { OwnShelfSettings } from '#/components/people/own-shelf-settings'
import { PeopleList } from '#/components/people/people-list'
import { useKeyring } from '#/lib/keys/keyring-context'
import { useActingAccount } from '#/lib/acting-account'

// Everyone, and who follows whom (docs/e2ee-design.md 4.9).

export const Route = createFileRoute('/people')({ component: People })

function People() {
  const keyring = useKeyring()
  if (keyring.status === 'loading') return <PageLoading label="確認中…" />
  if (keyring.status === 'signed-out') return <SignInRequired />
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="text-3xl font-semibold tracking-tight">みんな</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        フォローして許可されると、その人が公開した本（本と評価）が見られます。読書メモ・価格・置き場所は見えません。
      </p>
      {keyring.status === 'error' && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {keyring.error}
        </p>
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
      {account.failed && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          選んでいたアカウントを確かめられませんでした。通信を確かめて、ページを開き直してください。
        </p>
      )}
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
