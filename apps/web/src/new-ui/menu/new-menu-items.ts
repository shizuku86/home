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

/**
 * The new UI's menu, from the top (docs/new-ui.md). `bar: false` keeps an
 * item out of the bar across the foot of a phone, which holds no more
 * than nine (it is still in the menu slid in from the left).
 */
export const newMenuItems = [
  { to: '/', name: 'home', icon: House, bar: true },
  { to: '/search', name: 'search', icon: Search, bar: true },
  { to: '/notifications', name: 'notifications', icon: Bell, bar: true },
  { to: '/calendar', name: 'calendar', icon: CalendarDays, bar: true },
  { to: '/life', name: 'life', icon: Sun, bar: true },
  { to: '/library', name: 'library', icon: BookOpen, bar: true },
  { to: '/items', name: 'items', icon: Package, bar: true },
  { to: '/quotes', name: 'quotes', icon: Quote, bar: false },
  { to: '/utilities', name: 'utilities', icon: Wrench, bar: true },
  { to: '/settings', name: 'settings', icon: Settings, bar: true },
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
