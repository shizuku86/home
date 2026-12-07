import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { BackLink } from '#/components/back-link'
import { PageLoading } from '#/components/loading'
import { authClient } from '#/lib/auth-client'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { useKeyring } from '#/lib/keys/keyring-context'
import { useActingAccount } from '#/lib/acting-account'
import { KeyUnlock } from '#/components/key-forms/key-unlock'
import { SpaceGate } from '#/components/space-gate'
import { sleepRoute } from '#/lib/sleep/sleep-route'
import { loadSleepSettings } from '#/lib/sleep/sleep-settings'
import { saveSleepSettings } from '#/lib/sleep/sleep-today'
import type { SleepSettings } from '#/lib/sleep/sleep-types'

export const Route = createFileRoute('/settings/sleep')({
  component: SleepSettingsPage,
})

function SleepSettingsPage() {
  // The settings are kept with the encrypted sleep records: the page opens
  // them first, asking for the password when the keys are closed.
  return (
    <SpaceGate
      route={sleepRoute}
      title="睡眠"
      opening="睡眠の記録を開いています…"
    >
      <Settings />
    </SpaceGate>
  )
}

function Settings() {
  const user = authClient.useSession().data?.user.id
  if (!user) return null
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <BackLink to="/settings">設定へ戻る</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">睡眠</h1>
      <Form key={user} user={user} />
    </main>
  )
}

function Form({ user }: { user: string }) {
  const [settings, setSettings] = useState<SleepSettings>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ error?: boolean; text: string }>()

  useEffect(() => {
    let current = true
    loadSleepSettings()
      .then((loaded) => {
        if (current) setSettings(loaded)
      })
      .catch((cause: unknown) => {
        if (current)
          setMessage({
            error: true,
            text: cause instanceof Error ? cause.message : String(cause),
          })
      })
    return () => {
      current = false
    }
  }, [])

  if (!settings)
    return message ? (
      <p role="alert" className="mt-6 text-sm text-destructive">
        {message.text}
      </p>
    ) : (
      <PageLoading label="読み込んでいます…" />
    )

  async function save(next: SleepSettings) {
    const before = settings
    setSettings(next)
    setBusy(true)
    setMessage(undefined)
    try {
      await saveSleepSettings(user, next)
      setMessage({ text: '保存しました。' })
    } catch (cause) {
      setSettings(before)
      setMessage({
        error: true,
        text: cause instanceof Error ? cause.message : String(cause),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-8 grid gap-6">
      <label className="grid gap-1 text-sm font-medium">
        一日の区切り
        <select
          className={inputClassName}
          disabled={busy}
          value={settings.dayStartHour}
          onChange={(event) =>
            void save({ ...settings, dayStartHour: Number(event.target.value) })
          }
        >
          {Array.from({ length: 24 }, (_, hour) => (
            <option key={hour} value={hour}>
              {hour}時
            </option>
          ))}
        </select>
        <span className="text-xs font-normal text-muted-foreground">
          この時刻から次の日として数えます。夜ふかしして0時を過ぎても、この時刻までは前の日です。
        </span>
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input
          checked={settings.prompt}
          className="mt-0.5 size-4"
          disabled={busy}
          type="checkbox"
          onChange={(event) =>
            void save({ ...settings, prompt: event.target.checked })
          }
        />
        <span>
          <span className="font-medium">
            記録するまで、ほかの機能を使えなくする
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            その日に一度も記録していないと、どのページを開いても上に「おはよう」「おやすみ」を出し、ほかは薄くなって押せなくなります。
          </span>
        </span>
      </label>
      <label className="flex items-start gap-3 text-sm">
        <input
          checked={settings.bedtimeLock}
          className="mt-0.5 size-4"
          disabled={busy}
          type="checkbox"
          onChange={(event) =>
            void save({ ...settings, bedtimeLock: event.target.checked })
          }
        />
        <span>
          <span className="font-medium">
            おやすみのあとは、おはようまで使えなくする
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            「おやすみ」を押すと、「おはよう」を押すまでほかの機能を使えなくなります。寝る前についスマートフォンを見てしまうのを防ぎます。
          </span>
        </span>
      </label>
      <SleepSharing />
      <AccountSleepSharing />
      <p className="text-xs text-muted-foreground">
        これらの設定はあなたのアカウントだけに効き、ほかの人には影響しません。設定のページは、記録の前でもいつでも開けます。
      </p>
      {message && (
        <p
          className={`text-sm ${message.error ? 'text-destructive' : 'text-muted-foreground'}`}
          role={message.error ? 'alert' : 'status'}
        >
          {message.text}
        </p>
      )}
    </div>
  )
}

/** Whether accepted followers see the sleep records (4.9). */
function SleepSharing() {
  const { sleepVisibility, setSleepVisibility, canShare } = useSealedLibrary()
  const keyring = useKeyring()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ error?: boolean; text: string }>()
  const isPublic = sleepVisibility === 'public'

  async function toggle() {
    setBusy(true)
    setMessage(undefined)
    try {
      await setSleepVisibility(isPublic ? 'private' : 'public')
      setMessage({
        text: isPublic
          ? '非公開にしました。フォロワーからは見えなくなりました。'
          : '公開しました。',
      })
    } catch {
      setMessage({
        error: true,
        text: isPublic
          ? '非公開にしましたが、フォロワーの画面から消せませんでした。少しあとで自動でやり直します。'
          : '設定を保存できませんでした。',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-1 text-sm">
      <label className="flex items-start gap-3">
        <input
          checked={isPublic}
          className="mt-0.5 size-4"
          disabled={busy || !canShare}
          role="switch"
          type="checkbox"
          onChange={() => void toggle()}
        />
        <span>
          <span className="font-medium">睡眠記録をフォロワーに公開する</span>
          <span className="mt-1 block text-xs text-muted-foreground">
            フォローを許可した人だけが、あなたの睡眠時間と、おやすみ・おはようの時刻（直近100回分）を見られます。運営者を含め、ほかの人には見えません。
          </span>
        </span>
      </label>
      {!canShare &&
        (keyring.status === 'locked' ? (
          <KeyUnlock />
        ) : (
          <p className="text-xs text-muted-foreground">読み込んでいます…</p>
        ))}
      {message && (
        <p
          role={message.error ? 'alert' : 'status'}
          className={`text-xs ${message.error ? 'text-destructive' : 'text-muted-foreground'}`}
        >
          {message.text}
        </p>
      )}
      <Link className="text-xs underline underline-offset-4" to="/people/me">
        フォロワーからの見え方を確認
      </Link>
    </div>
  )
}

/**
 * Whether each added account's followers see the sleep records too
 * (docs/accounts-design.md A2-4c): a checkbox each, off unless chosen.
 */
function AccountSleepSharing() {
  const { setAccountSleep, canShare } = useSealedLibrary()
  const keyring = useKeyring()
  const { personas } = useActingAccount()
  const added = personas?.filter((p) => !p.first) ?? []
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ error?: boolean; text: string }>()
  if (!added.length || !canShare) return null
  const entries = (keyring.vault?.personas ?? {}) as Record<
    string,
    { sleepShared?: boolean } | undefined
  >

  async function change(persona: string, shared: boolean) {
    setBusy(true)
    setMessage(undefined)
    try {
      await setAccountSleep(persona, shared)
      setMessage({
        text: shared
          ? 'このアカウントのフォロワーにも見せます。'
          : 'このアカウントのフォロワーからは見えなくなりました。',
      })
    } catch {
      setMessage({
        error: true,
        text: shared
          ? '設定を保存できませんでした。'
          : 'このアカウントのフォロワーの画面から消せませんでした。設定は変えていません。通信を確かめて、もう一度お試しください。',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <fieldset className="mt-4 grid gap-1 text-sm">
      <legend className="font-medium">
        ほかのアカウントのフォロワーにも見せる
      </legend>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {added.map((persona) => (
          <label key={persona.id} className="flex items-center gap-2">
            <input
              checked={entries[persona.id]?.sleepShared === true}
              className="size-4"
              disabled={busy || !entries[persona.id]}
              type="checkbox"
              onChange={(event) =>
                void change(persona.id, event.target.checked)
              }
            />
            {persona.name}
          </label>
        ))}
      </div>
      {message && (
        <p
          role={message.error ? 'alert' : 'status'}
          className={`text-xs ${message.error ? 'text-destructive' : 'text-muted-foreground'}`}
        >
          {message.text}
        </p>
      )}
    </fieldset>
  )
}
