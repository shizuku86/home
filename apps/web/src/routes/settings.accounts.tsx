import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'

import { BackLink } from '#/components/back-link'
import { KeyUnlock } from '#/components/key-forms'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { useKeyring } from '#/lib/keyring'
import {
  changeHandle,
  createPersona,
  deletePersona,
  handlePattern,
  listPersonas,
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

function Accounts() {
  const keyring = useKeyring()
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
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        追加したアカウントに切り替えて、フォローや本棚を分けて見せる機能は準備中です。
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
                </p>
                <p className="text-sm text-muted-foreground">
                  {persona.handle ? `@${persona.handle}` : 'ID未設定'}
                </p>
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
    setHandle(persona.handle ?? '')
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
