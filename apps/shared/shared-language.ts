// The language the shared code's words are shown in (text/<language>/
// shared/). Japanese unless the app showing them says otherwise: the web
// app reads it from the language chosen on the device.

let read: () => string = () => 'ja'

export const sharedLanguage = () => read()

/** Shows the shared words in the language `language` names from now on. */
export function readSharedLanguageFrom(language: () => string) {
  read = language
}
