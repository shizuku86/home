/**
 * Each language's name in itself, for choosing it. Not read from the
 * `.lang` files on purpose: a reader who cannot read the language shown
 * still finds their own (docs/text.md).
 */
export const languageNames: Partial<Record<string, string>> = {
  ja: '日本語',
  en: 'English',
}
