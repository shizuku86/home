import { createFileRoute } from '@tanstack/react-router'
import { errorText } from '#/lib/error-text'
import { useEffect, useRef, useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { SignInRequired } from '#/components/sign-in-required'
import { Avatar } from '#/components/avatar'
import { BackLink } from '#/components/back-link'
import { PageLoading } from '#/components/loading'
import { Button } from '#/components/ui/button'
import { StatusMessage } from '#/components/status-message'
import type { Notice } from '#/components/status-message'
import { authClient } from '#/lib/auth-client'
import { squareIcon } from '#/lib/photo'
import { rememberProfile } from '#/lib/profile/my-profile'
import {
  maxBioLength,
  maxNameLength,
  myProfile,
  removeIcon,
  saveIcon,
  saveProfile,
} from '#/lib/profile/profile-api'
import type { Profile } from '#/lib/profile/profile-api'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import settingsText from '#/text/settings.gen'

const say = textOf(settingsText)
// The display name, self-introduction and icon that every signed-in user
// sees (docs/e2ee-design.md 4.10).

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

export const Route = createFileRoute('/old/settings/profile')({
  // `account`: an added account (A2) whose profile is edited instead.
  validateSearch: (search: Record<string, unknown>): { account?: string } =>
    typeof search.account === 'string' && uuid.test(search.account)
      ? { account: search.account }
      : {},
  component: ProfileSettings,
})

function ProfileSettings() {
  const session = authClient.useSession()
  const user = session.data?.user.id
  const { account } = Route.useSearch()
  if (session.isPending)
    return <PageLoading label={say('settings-index.label')} />
  if (!user) return <SignInRequired />
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      {account ? (
        <BackLink to="/old/settings/accounts">
          {say('settings-profile.back-link')}
        </BackLink>
      ) : (
        <BackLink to="/old/settings">{say('back')}</BackLink>
      )}
      <h1 className="text-3xl font-semibold tracking-tight">
        {account ? say('settings-profile.h1') : say('settings-profile.h1-2')}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {say('settings-profile.p')}
      </p>
      <Form key={`${user}\n${account ?? ''}`} persona={account} user={user} />
    </main>
  )
}

function Form({ user, persona }: { user: string; persona?: string }) {
  const [profile, setProfile] = useState<Profile>()
  const [name, setName] = useState('')
  const [bio, setBio] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Notice>()
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let current = true
    myProfile(persona)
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
            text: errorText(cause),
          })
      })
    return () => {
      current = false
    }
  }, [persona])

  /** The account menu shows the main account only. */
  function remember(next: Profile) {
    setProfile(next)
    if (!persona) rememberProfile(next)
  }

  async function run(task: () => Promise<void>, done: string) {
    setBusy(true)
    setMessage(undefined)
    try {
      await task()
      setMessage({ text: done })
    } catch (cause) {
      setMessage({
        error: true,
        text: errorText(cause),
      })
    } finally {
      setBusy(false)
    }
  }

  if (!profile)
    return message ? (
      <FormAlert className="mt-6" message={message.text} />
    ) : (
      <PageLoading label={say('settings-profile.label')} />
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
          {say('settings-profile.h2')}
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
            aria-label={say('settings-profile.aria-label')}
            className="sr-only"
            type="file"
            onChange={(event) => {
              const chosen = event.target.files?.[0]
              event.target.value = ''
              if (!chosen) return
              void run(async () => {
                const iconUrl = await saveIcon(
                  user,
                  await squareIcon(chosen),
                  persona,
                )
                remember({ ...profile, iconUrl })
              }, say('settings-profile.run'))
            }}
          />
          <Button
            disabled={busy}
            type="button"
            variant="outline"
            onClick={() => file.current?.click()}
          >
            {profile.iconUrl
              ? say('settings-profile.button')
              : say('settings-profile.button-2')}
          </Button>
          {profile.iconUrl && (
            <Button
              disabled={busy}
              type="button"
              variant="ghost"
              onClick={() =>
                void run(async () => {
                  await removeIcon(user, persona)
                  remember({ ...profile, iconUrl: null })
                }, say('settings-profile.run-2'))
              }
            >
              {say('settings-profile.button-3')}
            </Button>
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {say('settings-profile.p-2')}
        </p>
      </section>

      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (invalid) return
          void run(async () => {
            await saveProfile(user, { name: trimmed, bio }, persona)
            remember({ ...profile, name: trimmed, bio })
          }, say('settings-profile.run-3'))
        }}
      >
        <label className="grid gap-1 text-sm font-medium">
          {say('settings-profile.label-2')}
          <input
            className={inputClassName}
            maxLength={maxNameLength}
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-sm font-medium">
          {say('settings-profile.label-3')}
          <textarea
            className={`${inputClassName} min-h-28 py-2`}
            placeholder={say('settings-profile.placeholder')}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
          />
          <span
            className={`text-xs font-normal ${bioLength > maxBioLength ? 'text-destructive' : 'text-muted-foreground'}`}
          >
            {say('settings-profile.span', { bioLength, maxBioLength })}
          </span>
        </label>
        <div>
          <Button disabled={busy || invalid} type="submit">
            {say('settings-profile.button-4')}
          </Button>
        </div>
      </form>
      <StatusMessage message={message} />
    </div>
  )
}
