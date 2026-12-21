import { createFileRoute } from '@tanstack/react-router'

import { BackLink } from '#/components/back-link'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { ListDefaultsSection } from '#/components/list-defaults/list-defaults-section'
import { PageLoading } from '#/components/loading'
import { SignInRequired } from '#/components/sign-in-required'
import { useKeyring } from '#/lib/keys/keyring-context'
import { FormAlert } from '#/components/form-alert'

// How the lists of the library open, chosen by each user and kept
// encrypted with their keys, so every device shows them the same way.

export const Route = createFileRoute('/settings/library')({
  component: LibraryViewSettings,
})

function LibraryViewSettings() {
  const keyring = useKeyring()
  if (keyring.status === 'loading') return <PageLoading label="確認中…" />
  if (keyring.status === 'signed-out') return <SignInRequired />
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <BackLink to="/settings">設定へ戻る</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">蔵書の表示</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        一覧を開いたときの並び順・まとめ方・表示です。一覧の「今の表示を既定にする」でも変えられます。
      </p>
      {keyring.status === 'error' && (
        <FormAlert className="mt-6" message={keyring.error} />
      )}
      {keyring.status === 'locked' && <KeyUnlock />}
      {keyring.status === 'unlocked' && (
        <div className="mt-8 grid gap-6">
          <ListDefaultsSection
            kind="books"
            note="ほかの人の本棚も、この表示で開きます。"
            title="本"
          />
          <ListDefaultsSection kind="magazines" title="雑誌" />
        </div>
      )}
    </main>
  )
}
