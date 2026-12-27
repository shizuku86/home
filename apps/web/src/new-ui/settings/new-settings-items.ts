import { TextSizeChoice } from '../accessibility/text-size-choice'
import { AboutSite } from './about-site'
import { AssistantSettings } from './assistant-settings'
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
    to: '/settings/accessibility',
    Detail: TextSizeChoice,
  },
  { name: 'language', to: '/settings/language', Detail: LanguageSettings },
  { name: 'profile', to: '/settings/profile', Detail: ProfileSettings },
  { name: 'accounts', to: '/settings/accounts', Detail: AccountsSettings },
  { name: 'invites', to: '/settings/invites', Detail: InviteSettings },
  { name: 'library', to: '/settings/library', Detail: LibrarySettings },
  { name: 'life', to: '/settings/life', Detail: LifeSettings },
  {
    name: 'assistant',
    to: '/settings/assistant',
    Detail: AssistantSettings,
  },
  { name: 'security', to: '/settings/security', Detail: SecuritySettings },
  { name: 'control', to: '/settings/control', Detail: ControlSettings },
  { name: 'about', to: '/settings/about', Detail: AboutSite },
] as const

export type NewSettingsItemName = (typeof newSettingsItems)[number]['name']
