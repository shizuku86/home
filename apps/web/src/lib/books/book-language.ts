import { textOf } from '../text/text'
import booksText from '../../text/books.gen'

const say = textOf(booksText)

/** The languages a book can be in, with their names on screen. */
export const languageLabels = {
  get ja() {
    return say('book-language.ja')
  },
  get ko() {
    return say('book-language.ko')
  },
  get en() {
    return say('book-language.en')
  },
  get other() {
    return say('book-language.other')
  },
} as const

export type Language = keyof typeof languageLabels

/** In the order they are offered. */
export const bookLanguages = Object.keys(languageLabels) as Language[]

/** The language `value` names, or undefined when it names none. */
export const languageOf = (value: unknown) =>
  bookLanguages.find((language) => language === value)
