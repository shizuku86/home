import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useId, useRef, useState } from 'react'
import { Eye, LogOut, Settings, UserRound, X } from 'lucide-react'

import { Avatar } from '#/components/avatar'
import { authClient } from '#/lib/auth-client'
import { refreshProfile, useMyProfile } from '#/lib/profile'
import { signOut } from '#/lib/sign-out'

const itemClassName =
  'flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring'

/**
 * The signed-in person's icon at the top right. It opens their profile,
 * the settings and sign-out.
 */
export function AccountMenu() {
  const session = authClient.useSession()
  const user = session.data?.user
  const profile = useMyProfile(user?.id)
  const navigate = useNavigate()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const [open, setOpen] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  // Opening reads the profile again: a failed read, or a change made in
  // another tab, shows without reloading the page.
  const userId = user?.id
  useEffect(() => {
    if (open && userId) void refreshProfile(userId)
  }, [open, userId])
  // Closes on moving to another page, a click elsewhere or Escape.
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  if (!user) return null
  const name = profile?.name ?? user.name

  return (
    <div className="relative" ref={root}>
      <button
        ref={button}
        aria-controls={panelId}
        aria-expanded={open}
        aria-label="アカウント"
        className="flex size-10 items-center justify-center rounded-full hover:ring-2 hover:ring-accent focus-visible:outline-2 focus-visible:outline-ring"
        type="button"
        onClick={() => setOpen(true)}
      >
        <Avatar className="size-9" name={name} url={profile?.iconUrl} />
      </button>
      {open && (
        <div
          className="absolute top-12 right-0 z-40 w-72 rounded-2xl border bg-background p-2 shadow-lg"
          id={panelId}
        >
          <div className="flex items-center gap-3 py-2 pl-3">
            <Avatar name={name} url={profile?.iconUrl} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {user.email}
              </p>
            </div>
            <button
              aria-label="閉じる"
              className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              type="button"
              onClick={() => {
                setOpen(false)
                button.current?.focus()
              }}
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          {profile?.bio && (
            <p className="line-clamp-3 px-3 pb-2 text-xs whitespace-pre-line text-muted-foreground">
              {profile.bio}
            </p>
          )}
          <nav aria-label="アカウントメニュー" className="border-t pt-2">
            <Link className={itemClassName} to="/people/me">
              <Eye aria-hidden="true" className="size-4" />
              ほかの人からの見え方
            </Link>
            <Link className={itemClassName} to="/settings/profile">
              <UserRound aria-hidden="true" className="size-4" />
              プロフィールを編集
            </Link>
            <Link className={itemClassName} to="/settings">
              <Settings aria-hidden="true" className="size-4" />
              設定
            </Link>
            <button
              className={itemClassName}
              disabled={leaving}
              type="button"
              onClick={() => {
                setLeaving(true)
                void signOut()
                  .then(() => navigate({ to: '/login' }))
                  .finally(() => setLeaving(false))
              }}
            >
              <LogOut aria-hidden="true" className="size-4" />
              {leaving ? 'ログアウト中…' : 'ログアウト'}
            </button>
          </nav>
        </div>
      )}
    </div>
  )
}
