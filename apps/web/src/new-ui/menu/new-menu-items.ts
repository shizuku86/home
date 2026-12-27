import {
  Bell,
  BookOpen,
  CalendarDays,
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
  { to: '/calendar', name: 'calendar', icon: CalendarDays },
  { to: '/life', name: 'life', icon: Sun },
  { to: '/library', name: 'library', icon: BookOpen },
  { to: '/items', name: 'items', icon: Package },
  { to: '/quotes', name: 'quotes', icon: Quote },
  { to: '/utilities', name: 'utilities', icon: Wrench },
  { to: '/settings', name: 'settings', icon: Settings },
] as const

export type NewMenuItem = (typeof newMenuItems)[number]

/**
 * The bar across the foot of a phone, from the left: five at most. The
 * rest are in the menu slid in from the left.
 */
const barPaths: readonly string[] = [
  '/',
  '/search',
  '/life',
  '/notifications',
  '/calendar',
]

export const newBarItems = newMenuItems
  .filter((item) => barPaths.includes(item.to))
  .sort((a, b) => barPaths.indexOf(a.to) - barPaths.indexOf(b.to))

/**
 * Whether the page shown is the item's: the home itself only, the others
 * with the pages under them.
 */
export function isMenuItemOpen(to: string, pathname: string) {
  if (to === '/') return pathname === '/'
  return pathname === to || pathname.startsWith(`${to}/`)
}
