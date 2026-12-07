import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { Avatar } from '#/components/avatar'
import { KeyUnlock, messageOf } from '#/components/key-forms'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import {
  accept,
  follow,
  loadPeople,
  loadShelves,
  removeFollower,
  unfollow,
} from '#/lib/follows'
import type { Person } from '#/lib/follows'
import { useKeyring } from '#/lib/keys/keyring-context'
import { useSealedLibrary } from '#/lib/sealed-library'
import { useActingAccount } from '#/lib/acting-account'
import { SegmentedControl } from '#/components/ui/segmented-control'
import type { Store } from '@shizuku86/e2ee'

// Everyone, and who follows whom (docs/e2ee-design.md 4.9).

export const Route = createFileRoute('/people')({ component: People })

function People() {
  const keyring = useKeyring()
  if (keyring.status === 'loading') return <PageLoading label="確認中…" />
  if (keyring.status === 'signed-out')
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">ログインが必要です</h1>
        <Button className="mt-6" asChild>
          <Link to="/login">ログインへ</Link>
        </Button>
      </main>
    )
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
  const added = account.personas?.filter((p) => !p.first) ?? []
  const main = account.personas?.find((p) => p.first)
  return (
    <>
      {main && added.length > 0 && (
        <section className="mt-6" aria-label="使うアカウント">
          <SegmentedControl
            label="使うアカウント"
            options={[main, ...added].map((p) => ({
              value: p.id,
              label: p.name,
            }))}
            value={account.acting ?? main.id}
            onChange={(id) => account.choose(id === main.id ? undefined : id)}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            フォローや許可は、選んだアカウントで行います。ほかの人には、選んだアカウントだけが見えます。
          </p>
        </section>
      )}
      {account.failed && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          選んでいたアカウントを確かめられませんでした。通信を確かめて、ページを開き直してください。
        </p>
      )}
      {account.acting ? <AddedShelfNote /> : <OwnShelfSettings />}
      {/* Another account starts afresh: nothing of the last one shows. */}
      <List
        key={account.viewer}
        persona={account.acting}
        store={account.store}
        viewer={account.viewer}
      />
    </>
  )
}

/** For an added account: which books its followers see. */
function AddedShelfNote() {
  return (
    <section className="mt-8 rounded-lg border p-4">
      <h2 className="font-medium">このアカウントの本棚</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        このアカウントのフォロワーに見えるのは、本の詳細でこのアカウントを選んだ本だけです。新しく登録した本は見えません。睡眠の記録は、睡眠の設定でこのアカウントを選んだときだけ見えます。
      </p>
    </section>
  )
}

/** What followers see of the owner's books, and the default for new ones. */
function OwnShelfSettings() {
  const { defaultVisibility, setDefaultVisibility } = useSealedLibrary()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const isPublic = defaultVisibility === 'public'

  async function toggle() {
    setBusy(true)
    setError(undefined)
    try {
      await setDefaultVisibility(isPublic ? 'private' : 'public')
    } catch {
      setError('設定を保存できませんでした。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-labelledby="own-shelf-heading"
      className="mt-8 rounded-lg border p-4"
    >
      <h2 id="own-shelf-heading" className="font-medium">
        あなたの本棚
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        フォロワーに見えるのは、公開にした本だけです。本の詳細やまとめて設定で切り替えられます。
      </p>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          role="switch"
          className="size-4"
          checked={isPublic}
          disabled={busy}
          onChange={() => void toggle()}
        />
        新しく登録する本を公開にする
      </label>
      {error && (
        <p role="alert" className="mt-1 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" asChild>
          <Link to="/people/me">フォロワーからの見え方を確認</Link>
        </Button>
        <Button size="sm" variant="ghost" asChild>
          <Link to="/settings/profile">プロフィールを編集</Link>
        </Button>
      </div>
    </section>
  )
}

function List({
  persona,
  store,
  viewer,
}: {
  /** The added account acted as; undefined for the main one. */
  persona: string | undefined
  store: Store | undefined
  viewer: string
}) {
  const keyring = useKeyring()
  const { syncShelf } = useSealedLibrary()
  const user = keyring.authUserId
  const [people, setPeople] = useState<Person[]>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string>()

  const load = useCallback(async () => {
    try {
      // Not before the account acted as is settled (its store made).
      if (!store) return
      const list = await loadPeople(viewer, persona)
      setPeople(list)
      // Read the shelves of those followed now, so opening one is instant.
      const followed = list
        .filter((p) => p.following === 'accepted')
        .map((p) => p.id)
      if (viewer) loadShelves(store, viewer, followed).catch(() => undefined)
    } catch (cause) {
      setMessage(messageOf(cause))
    }
  }, [viewer, persona, store])
  useEffect(() => {
    void load()
  }, [load])

  async function run(action: () => Promise<unknown>, shelf = false) {
    setBusy(true)
    setMessage(undefined)
    try {
      await action()
      await load()
      if (shelf) await syncShelf()
    } catch (cause) {
      setMessage(
        cause instanceof Error && /keys changed/.test(cause.message)
          ? 'この人の登録情報が変わっています。安全のため、いまは続けられません。'
          : messageOf(cause),
      )
    }
    setBusy(false)
  }

  if (!people || !user || !store) return <PageLoading label="読み込み中…" />
  const asking = people.filter((p) => p.follower === 'asked')

  return (
    <>
      {message && (
        <p role="alert" className="mt-6 text-sm text-destructive">
          {message}
        </p>
      )}
      {asking.length > 0 && (
        <section className="mt-8">
          <h2 className="font-semibold">フォローのお願い</h2>
          <ul className="mt-3 divide-y rounded-2xl border">
            {asking.map((person) => (
              <li
                key={person.id}
                className="flex items-center justify-between gap-3 px-4 py-3"
              >
                <span className="min-w-0 truncate">{person.name}</span>
                <span className="flex shrink-0 gap-2">
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run(() => accept(store, user, person, persona), true)
                    }
                  >
                    許可する
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(() => removeFollower(user, person.id, persona))
                    }
                  >
                    断る
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="mt-8">
        <ul className="divide-y rounded-2xl border">
          {people.length === 0 && (
            <li className="px-4 py-3 text-sm text-muted-foreground">
              まだ誰もいません。
            </li>
          )}
          {people.map((person) => (
            <li
              key={person.id}
              data-testid="person"
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <span className="flex min-w-0 flex-1 items-start gap-3">
                <Avatar name={person.name} url={person.iconUrl} />
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {person.name}
                  </span>
                  {person.bio && (
                    <span
                      className="mt-0.5 line-clamp-2 text-sm whitespace-pre-line text-muted-foreground [overflow-wrap:anywhere]"
                      data-testid="person-bio"
                    >
                      {person.bio}
                    </span>
                  )}
                  {person.follower === 'accepted' && (
                    <span className="block text-xs text-muted-foreground">
                      あなたをフォローしています
                    </span>
                  )}
                </span>
              </span>
              <span className="flex shrink-0 flex-wrap gap-2">
                {person.following === 'none' && (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void run(() => follow(store, user, person, persona))
                    }
                  >
                    フォローする
                  </Button>
                )}
                {person.following === 'asked' && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(() => unfollow(user, person.id, persona))
                    }
                  >
                    申請中（取り消す）
                  </Button>
                )}
                {person.following === 'accepted' && (
                  <>
                    <Button size="sm" asChild>
                      <Link to="/people/$id" params={{ id: person.id }}>
                        本棚を見る
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void run(() => unfollow(user, person.id, persona))
                      }
                    >
                      フォローをやめる
                    </Button>
                  </>
                )}
                {person.follower === 'accepted' && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => removeFollower(user, person.id, persona),
                        true,
                      )
                    }
                  >
                    フォロワーから外す
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
