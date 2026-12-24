import { TextSizeChoice } from '../accessibility/text-size-choice'
import { AboutSite } from './about-site'
import { AccountsSettings } from './accounts-settings'
import { ControlSettings } from './control-settings'
import { InviteSettings } from './invite-settings'
import { LanguageSettings } from './language-settings'
import { LibrarySettings } from './library-settings'
import { LifeSettings } from './life-settings'
import { ProfileSettings } from './profile-settings'
import { SecuritySettings } from './security-settings'

/** The settings, in the order of their list, each with what it shows. */
export const newSettingsItems = [
  {
    name: 'accessibility',
    to: '/new/settings/accessibility',
    Detail: TextSizeChoice,
  },
  { name: 'language', to: '/new/settings/language', Detail: LanguageSettings },
  { name: 'profile', to: '/new/settings/profile', Detail: ProfileSettings },
  { name: 'accounts', to: '/new/settings/accounts', Detail: AccountsSettings },
  { name: 'invites', to: '/new/settings/invites', Detail: InviteSettings },
  { name: 'library', to: '/new/settings/library', Detail: LibrarySettings },
  { name: 'life', to: '/new/settings/life', Detail: LifeSettings },
  { name: 'security', to: '/new/settings/security', Detail: SecuritySettings },
  { name: 'control', to: '/new/settings/control', Detail: ControlSettings },
  { name: 'about', to: '/new/settings/about', Detail: AboutSite },
] as const

export type NewSettingsItemName = (typeof newSettingsItems)[number]['name']
