import { inputClassName } from '#/components/auth-card'
import { bookLanguages, languageLabels } from '#/lib/books/book-language'
import type { Language } from '#/lib/books/book-language'

/** The language a book is in. */
export function LanguageSelect({
  value,
  onChange,
  'aria-label': ariaLabel,
}: {
  value: Language
  onChange: (language: Language) => void
  'aria-label'?: string
}) {
  return (
    <select
      aria-label={ariaLabel}
      className={inputClassName}
      value={value}
      onChange={(event) => onChange(event.target.value as Language)}
    >
      {bookLanguages.map((language) => (
        <option key={language} value={language}>
          {languageLabels[language]}
        </option>
      ))}
    </select>
  )
}
