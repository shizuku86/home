import { useEffect, useRef, useState } from 'react'
import { Camera, X } from 'lucide-react'

import { Avatar } from '#/components/avatar'
import { authClient } from '#/lib/auth-client'
import { errorText } from '#/lib/error-text'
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
import { cn } from '#/lib/utils'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'

import { textOf } from '#/lib/text/text'
import newProfileEditText from '#/text/new-profile-edit.gen'

const say = textOf(newProfileEditText)

/** What becomes of the icon when saved. */
type IconChange =
  | { kind: 'keep' }
  | { kind: 'new'; blob: Blob; url: string }
  | { kind: 'remove' }

const lengthOf = (text: string) => [...text.trim()].length

/**
 * プロフィールを編集, as Twitter's: the header band with the icon over
 * its foot (a camera on it to choose the picture, a cross to take it
 * off), then the name and the self-introduction, each with how much is
 * used. Nothing changes until 保存する; while saving it cannot be closed.
 * `persona`: an added account's id; the main account's when left out.
 * `onSaved` follows a save, and a save that went only part way (the
 * window then stays open and says why).
 */
export function ProfileEditDialog({
  persona,
  onClose,
  onSaved,
}: {
  persona?: string
  onClose: () => void
  onSaved: (whole: boolean) => void
}) {
  const user = authClient.useSession().data?.user.id
  const [profile, setProfile] = useState<Profile>()
  const [name, setName] = useState('')
  const [bio, setBio] = useState('')
  const [icon, setIcon] = useState<IconChange>({ kind: 'keep' })
  const [busy, setBusy] = useState(false)
  // A picture being cut square: nothing is saved or chosen meanwhile.
  const [preparing, setPreparing] = useState(false)
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  // Bumped by each choice and on closing: a later one wins.
  const choice = useRef(0)
  useEffect(
    () => () => {
      choice.current++
    },
    [],
  )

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
        if (current) setError(errorText(cause))
      })
    return () => {
      current = false
    }
  }, [persona])

  // A picture chosen and not kept is let go.
  useEffect(() => {
    if (icon.kind !== 'new') return
    return () => URL.revokeObjectURL(icon.url)
  }, [icon])

  const trimmed = name.trim()
  const nameLength = lengthOf(name)
  const bioLength = lengthOf(bio)
  const textChanged =
    !!profile && (trimmed !== profile.name || bio !== profile.bio)
  const iconChanged =
    icon.kind === 'new' || (icon.kind === 'remove' && !!profile?.iconUrl)
  const invalid =
    nameLength === 0 || nameLength > maxNameLength || bioLength > maxBioLength
  const shownIcon =
    icon.kind === 'new'
      ? icon.url
      : icon.kind === 'remove'
        ? null
        : profile?.iconUrl

  const choose = async (chosen: File) => {
    const mine = ++choice.current
    setError('')
    setPreparing(true)
    try {
      const blob = await squareIcon(chosen)
      if (choice.current !== mine) return
      setIcon({ kind: 'new', blob, url: URL.createObjectURL(blob) })
    } catch (cause) {
      if (choice.current === mine) setError(errorText(cause))
    } finally {
      if (choice.current === mine) setPreparing(false)
    }
  }

  const save = async () => {
    if (!profile || !user || invalid || preparing) return
    setBusy(true)
    setError('')
    let next = profile
    // What went through is kept, even when a later part fails.
    const keep = () => {
      setProfile(next)
      if (!persona) rememberProfile(next)
    }
    try {
      if (icon.kind === 'new') {
        next = { ...next, iconUrl: await saveIcon(user, icon.blob, persona) }
        keep()
        setIcon({ kind: 'keep' })
      } else if (icon.kind === 'remove' && next.iconUrl) {
        await removeIcon(user, persona)
        next = { ...next, iconUrl: null }
        keep()
        setIcon({ kind: 'keep' })
      }
      if (textChanged) {
        await saveProfile(user, { name: trimmed, bio }, persona)
        next = { ...next, name: trimmed, bio }
        keep()
      }
      onSaved(true)
    } catch (cause) {
      setError(errorText(cause))
      setBusy(false)
      if (next !== profile) onSaved(false)
    }
  }

  const field =
    'block rounded-md border border-n-line px-2.5 pt-1.5 pb-1 focus-within:border-n-accent focus-within:ring-1 focus-within:ring-n-accent'
  const count = (length: number, max: number) => (
    <span
      aria-hidden="true"
      className={cn(length > max && 'text-n-danger', 'tabular-nums')}
    >
      {say('count', { length, max })}
    </span>
  )

  return (
    <NewDialog
      title={say('title')}
      description={say('lead')}
      closable={!busy}
      onClose={onClose}
      footer={
        <button
          type="button"
          disabled={
            !profile ||
            !user ||
            busy ||
            preparing ||
            invalid ||
            (!textChanged && !iconChanged)
          }
          className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
          onClick={() => void save()}
        >
          {busy ? say('saving') : say('save')}
        </button>
      }
    >
      {profile ? (
        <div>
          {/* No header images yet: a plain band, as on the profile. */}
          <div
            role="img"
            aria-label={say('banner')}
            className="-mx-4 -mt-3 aspect-[3/1] bg-n-line"
          />
          <div className="relative -mt-12 size-28">
            <Avatar
              name={trimmed || profile.name}
              url={shownIcon}
              className="size-28 border-4 border-n-bg bg-n-surface text-n-3xl text-n-muted"
            />
            {/* The camera stays in the middle, dimming the icon as on
                Twitter; taking it off is a corner of its own, so nothing
                moves under a second press. */}
            <div className="absolute inset-1 flex items-center justify-center rounded-full bg-black/25">
              <button
                type="button"
                disabled={busy || preparing}
                aria-label={shownIcon ? say('icon-change') : say('icon-choose')}
                title={shownIcon ? say('icon-change') : say('icon-choose')}
                className="inline-flex size-11 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/40 focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-50"
                onClick={() => file.current?.click()}
              >
                <Camera aria-hidden="true" className="size-5" />
              </button>
            </div>
            {shownIcon && (
              <button
                type="button"
                disabled={busy || preparing}
                aria-label={say('icon-remove')}
                title={say('icon-remove')}
                className="absolute right-0 bottom-0 inline-flex size-8 items-center justify-center rounded-full border-2 border-n-bg bg-n-ink text-n-bg hover:opacity-80 focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-50"
                onClick={() => setIcon({ kind: 'remove' })}
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            )}
            <input
              ref={file}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              // Opened by the camera, which is what is read out.
              aria-hidden="true"
              className="sr-only"
              tabIndex={-1}
              onChange={(event) => {
                const chosen = event.target.files?.[0]
                event.target.value = ''
                if (chosen) void choose(chosen)
              }}
            />
          </div>
          <p className="mt-1 text-n-xs text-n-muted">{say('icon-note')}</p>

          <label className={cn(field, 'mt-4')}>
            <span className="flex justify-between gap-2 text-n-xs text-n-muted">
              <span>{say('name')}</span>
              {count(nameLength, maxNameLength)}
            </span>
            <input
              value={name}
              required
              disabled={busy}
              className="w-full bg-transparent py-0.5 outline-none"
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          {nameLength === 0 && (
            <p className="mt-1 text-n-xs text-n-danger">{say('name-empty')}</p>
          )}
          <label className={cn(field, 'mt-4')}>
            <span className="flex justify-between gap-2 text-n-xs text-n-muted">
              <span>{say('bio')}</span>
              {count(bioLength, maxBioLength)}
            </span>
            <textarea
              value={bio}
              disabled={busy}
              rows={4}
              placeholder={say('bio-placeholder')}
              className="block w-full resize-y bg-transparent py-0.5 outline-none"
              onChange={(event) => setBio(event.target.value)}
            />
          </label>
        </div>
      ) : (
        !error && (
          <p role="status" className="text-n-sm text-n-muted">
            {say('loading')}
          </p>
        )
      )}
      <p
        role={error ? 'alert' : 'status'}
        className="mt-2 min-h-5 text-n-sm text-n-danger"
      >
        {error}
      </p>
    </NewDialog>
  )
}
