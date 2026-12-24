import {
  BookOpen,
  Languages,
  LibraryBig,
  Eye,
  Moon,
  Sunrise,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UserRound,
  UsersRound,
} from 'lucide-react'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
/** Every page under 設定, in the order shown. */
export const settingsPages = [
  {
    to: '/old/settings/profile',
    get label() {
      return say('settings-pages.label')
    },
    get description() {
      return say('settings-pages.description')
    },
    icon: UserRound,
  },
  {
    to: '/old/settings/accounts',
    get label() {
      return say('account-menu.aria-label')
    },
    get description() {
      return say('settings-pages.description-2')
    },
    icon: UsersRound,
  },
  {
    to: '/old/settings/library',
    get label() {
      return say('settings-pages.label-2')
    },
    get description() {
      return say('settings-pages.description-3')
    },
    icon: BookOpen,
  },
  {
    to: '/old/settings/shelf',
    get label() {
      return say('settings-pages.label-3')
    },
    get description() {
      return say('settings-pages.description-4')
    },
    icon: LibraryBig,
  },
  {
    to: '/old/settings/sleep',
    get label() {
      return say('health-pages.label')
    },
    get description() {
      return say('settings-pages.description-5')
    },
    icon: Moon,
  },
  {
    to: '/old/settings/routine',
    get label() {
      return say('settings-pages.label-4')
    },
    get description() {
      return say('settings-pages.description-6')
    },
    icon: Sunrise,
  },
  {
    to: '/old/settings/cleaning',
    get label() {
      return say('settings-pages.label-5')
    },
    get description() {
      return say('settings-pages.description-7')
    },
    icon: Sparkles,
  },
  {
    to: '/old/people/me',
    get label() {
      return say('settings-pages.label-6')
    },
    get description() {
      return say('settings-pages.description-8')
    },
    icon: Eye,
  },
  {
    to: '/old/settings/language',
    get label() {
      return say('settings-pages.label-7')
    },
    get description() {
      return say('settings-pages.description-9')
    },
    icon: Languages,
  },
  {
    to: '/old/settings/security',
    get label() {
      return say('settings-pages.label-8')
    },
    get description() {
      return say('settings-pages.description-10')
    },
    icon: ShieldCheck,
  },
  {
    to: '/old/settings/invites',
    get label() {
      return say('settings-pages.label-9')
    },
    get description() {
      return say('settings-pages.description-11')
    },
    icon: UserPlus,
  },
] as const
