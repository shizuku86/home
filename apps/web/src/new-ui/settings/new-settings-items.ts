import { TextSizeChoice } from '../accessibility/text-size-choice'
import { AboutSite } from './about-site'

/** The settings, in the order of their list, each with what it shows. */
export const newSettingsItems = [
  {
    name: 'accessibility',
    to: '/new/settings/accessibility',
    Detail: TextSizeChoice,
  },
  { name: 'about', to: '/new/settings/about', Detail: AboutSite },
] as const

export type NewSettingsItemName = (typeof newSettingsItems)[number]['name']
