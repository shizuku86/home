import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'

import { BackLink } from '#/components/back-link'
import { KeyUnlock } from '#/components/key-forms'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { useSealedLibrary } from '#/lib/sealed-library'
import { useKeyring } from '#/lib/keys/keyring-context'
import {
  changeHandle,
  createPersona,
  deletePersona,
  handlePattern,
  listPersonas,
  portfolioOrigin,
  setPersonaPublic,
} from '#/lib/personas'
import type { Persona } from '#/lib/personas'
import { inputClassName } from '#/components/auth-card'
import { maxNameLength } from '#/lib/profile'

export const Route = createFileRoute('/settings/accounts')({
  component: Accounts,
})

function errorText(cause: unknown) {
  return cause instanceof Error && cause.name !== 'TypeError'
    ? cause.message
    : '処理できませんでした。通信を確かめて、もう一度お試しください。'
}

const handleRule = '半角の英小文字・数字・「_」で3〜20文字'

/** Which window is open, and for which account. */
type Open =
  | { kind: 'add' }
  | { kind: 'handle'; persona: Persona }
  | { kind: 'delete'; persona: Persona }
  | { kind: 'public'; persona: Persona }

function Accounts() {
  const keyring = useKeyring()
  const { syncShelf } = useSealedLibrary()
  const user = keyring.authUserId
  const [personas, setPersonas] = useState<Persona[]>()
  const [message, setMessage] = useState<string>()
  const [open, setOpen] = useState<Open>()

  const load = useCallback(async () => {
    if (!user) return
    try {
      setPersonas(await listPersonas(user))
    } catch (cause) {
      setMessage(errorText(cause))
    }
  }, [user])
  useEffect(() => {
    void load()
  }, [load])

  if (keyring.status === 'loading') return <PageLoading label="確認中…" />
  if (keyring.status === 'signed-out' || !user)
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">ログインが必要です</h1>
        <Button className="mt-6" asChild>
          <Link to="/login">ログインへ</Link>
        </Button>
      </main>
    )

  const lender =
    keyring.status === 'unlocked'
      ? {
          authUserId: user,
          readVault: keyring.readVault,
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
      <BackLink to="/settings">設定へ戻る</BackLink>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">アカウント</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        1人で5つまでアカウントを持てます。記録（蔵書や睡眠など）はすべてのアカウントで共通です。ほかの人には、同じ人のアカウントだとは表示しません。ただし、投稿の時刻やアイコン・文体などから推測される可能性はあります。運営者には、どのアカウントが同じ人のものかがわかります。
      </p>

      {message && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {message}
        </p>
      )}

      {!personas ? (
        <PageLoading label="読み込み中…" />
      ) : (
        <ul
          className="mt-6 divide-y rounded-2xl border"
          aria-label="アカウント"
        >
          {personas.map((persona) => (
            <li
              key={persona.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="font-medium break-words">
                  {persona.name}
                  {persona.first && (
                    <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                      メイン
                    </span>
                  )}
                  {persona.public && (
                    <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                      公開中
                    </span>
                  )}
                </p>
                <p className="text-sm text-muted-foreground">
                  @{persona.handle}
                </p>
                {persona.public && (
                  <a
                    className="text-xs break-all underline underline-offset-4"
                    href={`${portfolioOrigin}/@${persona.handle}`}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {`${portfolioOrigin}/@${persona.handle}`}
                  </a>
                )}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" asChild>
                  <Link
                    search={persona.first ? {} : { account: persona.id }}
                    to="/settings/profile"
                  >
                    プロフィール
                  </Link>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setOpen({ kind: 'handle', persona })}
                >
                  IDを変える
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setOpen({ kind: 'public', persona })}
                >
                  公開の設定
                </Button>
                {!persona.first && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!lender}
                    onClick={() => setOpen({ kind: 'delete', persona })}
                  >
                    削除
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <section className="mt-6">
        {keyring.status === 'locked' && (
          <>
            <p className="text-sm text-muted-foreground">
              アカウントを追加・削除するには、パスワードを入力してください。
            </p>
            <KeyUnlock />
          </>
        )}
        {keyring.status === 'error' && (
          <p role="alert" className="text-sm text-destructive">
            {keyring.error}
          </p>
        )}
        <Button
          className="mt-2"
          disabled={!lender || (personas?.length ?? 0) >= 5}
          onClick={() => setOpen({ kind: 'add' })}
        >
          <Plus />
          アカウントを追加
        </Button>
      </section>

      {lender && (
        <AddDialog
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
        <DeleteDialog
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

/** Runs `action`, keeping the window open (and shut to closing) meanwhile. */
function useAction(onDone: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(undefined)
    try {
      await action()
      onDone()
    } catch (cause) {
      setError(errorText(cause))
    }
    setBusy(false)
  }
  return { busy, error, run, reset: () => setError(undefined) }
}

function HandleField({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="grid gap-1 text-sm font-medium">
      ID
      <span className="flex items-center gap-1">
        <span aria-hidden className="text-muted-foreground">
          @
        </span>
        <input
          autoCapitalize="none"
          autoComplete="off"
          className={inputClassName}
          maxLength={20}
          pattern="[a-z0-9_]{3,20}"
          required
          spellCheck={false}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </span>
      <span className="text-xs font-normal text-muted-foreground">
        {handleRule}
        。あとから変えられますが、変えると前のIDのページは開けなくなります。
      </span>
    </label>
  )
}

function AddDialog({
  open,
  onClose,
  onAdd,
}: {
  open: boolean
  onClose: () => void
  onAdd: (input: { name: string; handle: string }) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [handle, setHandle] = useState('')
  const close = () => {
    setName('')
    setHandle('')
    action.reset()
    onClose()
  }
  const action = useAction(close)
  const valid = name.trim() !== '' && handlePattern.test(handle)
  return (
    <Dialog
      open={open}
      title="アカウントを追加"
      onClose={() => {
        if (!action.busy) close()
      }}
      footer={
        <Button
          disabled={!valid || action.busy}
          form="add-account"
          type="submit"
        >
          {action.busy ? '追加中…' : '追加する'}
        </Button>
      }
    >
      <form
        className="grid gap-4"
        id="add-account"
        onSubmit={(event) => {
          event.preventDefault()
          if (valid) void action.run(() => onAdd({ name: name.trim(), handle }))
        }}
      >
        <label className="grid gap-1 text-sm font-medium">
          表示名
          <input
            className={inputClassName}
            maxLength={maxNameLength}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <HandleField value={handle} onChange={setHandle} />
        {action.error && (
          <p role="alert" className="text-sm text-destructive">
            {action.error}
          </p>
        )}
      </form>
    </Dialog>
  )
}

function HandleDialog({
  persona,
  onClose,
  onSave,
}: {
  persona: Persona | undefined
  onClose: () => void
  onSave: (persona: Persona, handle: string) => Promise<void>
}) {
  const [handle, setHandle] = useState('')
  const [shownFor, setShownFor] = useState<string>()
  // Starts from the account's current ID each time it opens.
  if (persona && shownFor !== persona.id) {
    setShownFor(persona.id)
    setHandle(persona.handle)
  }
  const close = () => {
    setShownFor(undefined)
    action.reset()
    onClose()
  }
  const action = useAction(close)
  const valid = handlePattern.test(handle) && handle !== persona?.handle
  return (
    <Dialog
      open={persona !== undefined}
      title={`${persona?.name ?? ''} のIDを変える`}
      onClose={() => {
        if (!action.busy) close()
      }}
      footer={
        <Button
          disabled={!valid || action.busy}
          form="change-handle"
          type="submit"
        >
          {action.busy ? '保存中…' : '保存する'}
        </Button>
      }
    >
      <form
        className="grid gap-4"
        id="change-handle"
        onSubmit={(event) => {
          event.preventDefault()
          if (persona && valid) void action.run(() => onSave(persona, handle))
        }}
      >
        <HandleField value={handle} onChange={setHandle} />
        {action.error && (
          <p role="alert" className="text-sm text-destructive">
            {action.error}
          </p>
        )}
      </form>
    </Dialog>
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
  persona: Persona | undefined
  onClose: () => void
  onSave: (persona: Persona, shown: boolean) => Promise<void>
}) {
  const [audience, setAudience] = useState<Audience>('followers')
  const [shownFor, setShownFor] = useState<string>()
  // Starts from the account's current choice each time it opens.
  if (persona && shownFor !== persona.id) {
    setShownFor(persona.id)
    setAudience(persona.public ? 'anyone' : 'followers')
  }
  const close = () => {
    setShownFor(undefined)
    action.reset()
    onClose()
  }
  const action = useAction(close)
  const changed = persona && (audience === 'anyone') !== persona.public
  return (
    <Dialog
      open={persona !== undefined}
      title={`${persona?.name ?? ''} の公開の設定`}
      onClose={() => {
        if (!action.busy) close()
      }}
      footer={
        <Button
          disabled={action.busy || !changed}
          onClick={() => {
            if (persona)
              void action.run(() => onSave(persona, audience === 'anyone'))
          }}
        >
          {action.busy ? '保存中…' : '保存する'}
        </Button>
      }
    >
      <SegmentedControl
        disabled={action.busy}
        label="見せる相手"
        options={[
          { value: 'followers', label: '承認したフォロワーだけ' },
          { value: 'anyone', label: '誰でも' },
        ]}
        value={audience}
        onChange={setAudience}
      />
      <div className="mt-3 grid gap-2 text-sm leading-6">
        <p>
          「誰でも」にすると、ログインしていない人も{' '}
          <span className="break-all">
            {portfolioOrigin}/@{persona?.handle}
          </span>{' '}
          で見られます。
        </p>
        <p>
          見えるのは、プロフィール（表示名・自己紹介・アイコン）と、
          {persona?.first
            ? '「公開」にした本'
            : '本の詳細でこのアカウントを選んだ本'}
          （タイトル・著者・評価など、フォロワーに見せるのと同じ項目）だけです。睡眠の記録は見えません。検索エンジンには載せないよう指定します。
        </p>
        <p className="text-muted-foreground">
          公開しているあいだ、この本棚は運営者を含め誰でも読めます。公開をやめると、すぐにサーバーから消します。ただし、それまでにほかの人が保存したものは消せません。
        </p>
      </div>
      {action.error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {action.error}
        </p>
      )}
    </Dialog>
  )
}

function DeleteDialog({
  persona,
  onClose,
  onDelete,
}: {
  persona: Persona | undefined
  onClose: () => void
  onDelete: (persona: Persona) => Promise<void>
}) {
  const action = useAction(onClose)
  return (
    <Dialog
      open={persona !== undefined}
      title={`${persona?.name ?? ''} を削除`}
      onClose={() => {
        if (!action.busy) {
          action.reset()
          onClose()
        }
      }}
      footer={
        <Button
          disabled={action.busy}
          variant="destructive"
          onClick={() => {
            if (persona) void action.run(() => onDelete(persona))
          }}
        >
          {action.busy ? '削除中…' : '削除する'}
        </Button>
      }
    >
      <p className="text-sm leading-6">
        このアカウントのフォローとフォロワー、このアカウントで見せていた本棚などが消えます。記録（蔵書や睡眠など）は消えません。元に戻せません。
      </p>
      {action.error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {action.error}
        </p>
      )}
    </Dialog>
  )
}
