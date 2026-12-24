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
  { to: '/', name: 'home', icon: House },
  { to: '/search', name: 'search', icon: Search },
  { to: '/notifications', name: 'notifications', icon: Bell },
  { to: '/life', name: 'life', icon: Sun },
  { to: '/library', name: 'library', icon: BookOpen },
  { to: '/items', name: 'items', icon: Package },
  { to: '/quotes', name: 'quotes', icon: Quote },
  { to: '/utilities', name: 'utilities', icon: Wrench },
  { to: '/settings', name: 'settings', icon: Settings },
] as const

export type NewMenuItem = (typeof newMenuItems)[number]

/**
 * Whether the page shown is the item's: the home itself only, the others
 * with the pages under them.
 */
export function isMenuItemOpen(to: string, pathname: string) {
  if (to === '/') return pathname === '/'
  return pathname === to || pathname.startsWith(`${to}/`)
}
