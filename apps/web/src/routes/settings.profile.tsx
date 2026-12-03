import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { Avatar } from '#/components/avatar'
import { BackLink } from '#/components/back-link'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { squareIcon } from '#/lib/photo'
import {
  maxBioLength,
  maxNameLength,
  myProfile,
  rememberProfile,
  removeIcon,
  saveIcon,
  saveProfile,
} from '#/lib/profile'
import type { Profile } from '#/lib/profile'

// The display name, self-introduction and icon that every signed-in user
// sees (docs/e2ee-design.md 4.10).

export const Route = createFileRoute('/settings/profile')({
  component: ProfileSettings,
})

function ProfileSettings() {
  const session = authClient.useSession()
  const user = session.data?.user.id
  if (session.isPending) return <PageLoading label="確認中…" />
  if (!user)
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="text-2xl font-semibold">ログインが必要です</h1>
        <Button className="mt-6" asChild>
          <Link to="/login">ログインへ</Link>
        </Button>
      </main>
    )
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <BackLink to="/settings">設定へ戻る</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">プロフィール</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        「みんな」や本棚の画面で、ログインしているほかの人に表示されます。蔵書と違って暗号化はしません。
      </p>
      <Form key={user} user={user} />
    </main>
  )
}

function Form({ user }: { user: string }) {
  const [profile, setProfile] = useState<Profile>()
  const [name, setName] = useState('')
  const [bio, setBio] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ error?: boolean; text: string }>()
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let current = true
    myProfile()
      .then((loaded) => {
        if (!current) return
        setProfile(loaded)
        setName(loaded.name)
        setBio(loaded.bio)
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

  async function run(task: () => Promise<void>, done: string) {
    setBusy(true)
    setMessage(undefined)
    try {
      await task()
      setMessage({ text: done })
    } catch (cause) {
      setMessage({
        error: true,
        text: cause instanceof Error ? cause.message : String(cause),
      })
    } finally {
      setBusy(false)
    }
  }

  if (!profile)
    return message ? (
      <p role="alert" className="mt-6 text-sm text-destructive">
        {message.text}
      </p>
    ) : (
      <PageLoading label="読み込んでいます…" />
    )

  const trimmed = name.trim()
  const nameLength = [...trimmed].length
  const bioLength = [...bio.trim()].length
  const invalid =
    nameLength === 0 || nameLength > maxNameLength || bioLength > maxBioLength

  return (
    <div className="mt-8 grid gap-6">
      <section aria-labelledby="icon-heading">
        <h2 id="icon-heading" className="text-sm font-medium">
          アイコン
        </h2>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Avatar
            className="size-20 text-2xl"
            name={trimmed || profile.name}
            url={profile.iconUrl}
          />
          <input
            ref={file}
            accept="image/jpeg,image/png,image/webp"
            aria-label="アイコンの画像"
            className="sr-only"
            type="file"
            onChange={(event) => {
              const chosen = event.target.files?.[0]
              event.target.value = ''
              if (!chosen) return
              void run(async () => {
                const iconUrl = await saveIcon(user, await squareIcon(chosen))
                setProfile((current) => current && { ...current, iconUrl })
                rememberProfile(user, { iconUrl })
              }, 'アイコンを変えました。')
            }}
          />
          <Button
            disabled={busy}
            type="button"
            variant="outline"
            onClick={() => file.current?.click()}
          >
            {profile.iconUrl ? '画像を変える' : '画像を選ぶ'}
          </Button>
          {profile.iconUrl && (
            <Button
              disabled={busy}
              type="button"
              variant="ghost"
              onClick={() =>
                void run(async () => {
                  await removeIcon(user)
                  setProfile(
                    (current) => current && { ...current, iconUrl: null },
                  )
                  rememberProfile(user, { iconUrl: null })
                }, 'アイコンを外しました。')
              }
            >
              外す
            </Button>
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          真ん中を正方形に切り抜いて使います。
        </p>
      </section>

      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (invalid) return
          void run(async () => {
            await saveProfile(user, { name: trimmed, bio })
            setProfile(
              (current) => current && { ...current, name: trimmed, bio },
            )
            rememberProfile(user, { name: trimmed, bio })
          }, '保存しました。')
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
        <label className="grid gap-1 text-sm font-medium">
          自己紹介
          <textarea
            className={`${inputClassName} min-h-28 py-2`}
            placeholder="好きなジャンルや、最近読んでいる本など"
            value={bio}
            onChange={(event) => setBio(event.target.value)}
          />
          <span
            className={`text-xs font-normal ${bioLength > maxBioLength ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {bioLength}/{maxBioLength}文字
          </span>
        </label>
        <div>
          <Button disabled={busy || invalid} type="submit">
            保存する
          </Button>
        </div>
      </form>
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
