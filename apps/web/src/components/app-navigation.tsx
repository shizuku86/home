import { Link, useRouterState } from '@tanstack/react-router'
import { useEffect } from 'react'
import {
  BellRing,
  BookOpen,
  Cloud,
  Home,
  Moon,
  Package,
  Plus,
  ShieldCheck,
  Utensils,
} from 'lucide-react'

import { authClient } from '#/lib/auth-client'
import { forgetListView } from '#/lib/library-view-memory'

const destinations = [
  { to: '/', label: 'ホーム', icon: Home },
  { to: '/library', label: '蔵書', icon: BookOpen },
  { to: '/sleep', label: '睡眠DB', icon: Moon },
  { to: '/meals', label: '食事・自炊', icon: Utensils },
  { to: '/items', label: '日用品・食品', icon: Package },
  { to: '/settings/cloudflare', label: 'Cloudflare利用状況', icon: Cloud },
  { to: '/settings/security', label: 'セキュリティ設定', icon: ShieldCheck },
] as const

export function AppNavigation({ children }: { children: React.ReactNode }) {
  const session = authClient.useSession()
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  })
  const inLibrary = pathname === '/library' || pathname.startsWith('/library/')
  // The list's sort and filters last only while the user stays in the
  // library; leaving it starts the next visit from the defaults.
  useEffect(() => {
    if (!inLibrary) forgetListView()
  }, [inLibrary])
  if (!session.data || pathname === '/login' || pathname === '/setup')
    return children

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <a
        href="#page-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-background focus:p-3 focus:ring-2"
      >
        本文へ移動
      </a>
      <aside className="border-b bg-muted/30 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div className="px-5 pt-5 pb-3 text-sm font-semibold tracking-tight">
          home.shizuku86.com
        </div>
        <nav
          aria-label="メインナビゲーション"
          className="flex flex-wrap gap-1 px-3 pb-4 lg:flex-col"
        >
          {destinations.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              activeOptions={{ exact: to === '/' }}
              activeProps={{
                className: 'bg-accent text-accent-foreground',
                'aria-current': 'page',
              }}
              inactiveProps={{
                className:
                  'text-muted-foreground hover:bg-accent hover:text-foreground',
              }}
              className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>
        {inLibrary && (
          <nav aria-label="蔵書ナビゲーション" className="border-t px-3 py-4">
            <p className="mb-2 px-3 text-xs font-medium text-muted-foreground">
              蔵書メニュー
            </p>
            <div className="flex flex-wrap gap-1 lg:flex-col">
              <Link
                to="/library"
                hash="registered-books"
                // Keeps the list's sort and filters when already on it.
                search={true}
                className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <BookOpen aria-hidden="true" className="size-4" />
                蔵書一覧
              </Link>
              <Link
                to="/library"
                hash="book-registration"
                // Keeps the list's sort and filters when already on it.
                search={true}
                className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Plus aria-hidden="true" className="size-4" />
                本を登録
              </Link>
              <Link
                to="/library/releases"
                className="flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <BellRing aria-hidden="true" className="size-4" />
                新刊
              </Link>
            </div>
          </nav>
        )}
      </aside>
      <div id="page-content" tabIndex={-1} className="min-w-0">
        {children}
      </div>
    </div>
  )
}
