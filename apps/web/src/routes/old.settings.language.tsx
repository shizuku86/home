import { createFileRoute } from '@tanstack/react-router'

import { BackLink } from '#/components/back-link'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { languageNames } from '#/lib/text/language-names'
import { chooseLanguage } from '#/lib/text/choose-language'
import { currentLanguage, languages } from '#/lib/text/language'
import type { Language } from '#/lib/text/language'
import { textOf } from '#/lib/text/text'
import settingsText from '#/text/settings.gen'

const say = textOf(settingsText)

export const Route = createFileRoute('/old/settings/language')({
  component: LanguageSettings,
})

function LanguageSettings() {
  return (
    <main className="mx-auto max-w-xl px-6 py-12">
      <BackLink to="/old/settings">{say('back')}</BackLink>
      <h1 className="text-3xl font-semibold tracking-tight">
        {say('language.title')}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {say('language.lead')}
      </p>
      <SegmentedControl<Language>
        className="mt-6"
        label={say('language.title')}
        labelHidden
        value={currentLanguage()}
        // Each in its own language, so anyone finds theirs.
        options={languages.map((language) => ({
          value: language,
          label: languageNames[language] ?? language,
        }))}
        onChange={chooseLanguage}
      />
    </main>
  )
}
