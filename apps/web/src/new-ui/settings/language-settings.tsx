import { chooseLanguage } from '#/lib/text/choose-language'
import { currentLanguage, languages } from '#/lib/text/language'
import type { Language } from '#/lib/text/language'
import { languageNames } from '#/lib/text/language-names'
import { NewChoice } from '../new-choice'
import { SettingsSection } from './settings-section'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

/** The language of the screens, for this device. */
export function LanguageSettings() {
  return (
    <SettingsSection title={say('language')} lead={say('language.lead')}>
      <NewChoice<Language>
        className="mt-3"
        legend={say('language')}
        legendHidden
        value={currentLanguage()}
        // Each in its own language, so anyone finds theirs.
        options={languages.map((language) => ({
          value: language,
          label: languageNames[language] ?? language,
        }))}
        onChange={chooseLanguage}
      />
    </SettingsSection>
  )
}
