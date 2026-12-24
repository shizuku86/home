import {
  Bell,
  BookOpen,
  House,
  Package,
  Quote,
  Search,
  Settings,
  Sun,
  Wrench,
} from 'lucide-react'

/** The new UI's menu, from the top (docs/new-ui.md). */
export const newMenuItems = [
  { to: '/new', name: 'home', icon: House },
  { to: '/new/search', name: 'search', icon: Search },
  { to: '/new/notifications', name: 'notifications', icon: Bell },
  { to: '/new/life', name: 'life', icon: Sun },
  { to: '/new/library', name: 'library', icon: BookOpen },
  { to: '/new/items', name: 'items', icon: Package },
  { to: '/new/quotes', name: 'quotes', icon: Quote },
  { to: '/new/utilities', name: 'utilities', icon: Wrench },
  { to: '/new/settings', name: 'settings', icon: Settings },
] as const

export type NewMenuItem = (typeof newMenuItems)[number]

/**
 * Whether the page shown is the item's: the home itself only, the others
 * with the pages under them.
 */
export function isMenuItemOpen(to: string, pathname: string) {
  if (to === '/new') return pathname === '/new'
  return pathname === to || pathname.startsWith(`${to}/`)
}
