import { languageLabels } from '#/lib/books/book-language'
import type { Book, BookCopy } from './types'

import { textOf } from '#/lib/text/text'
import bookDetailText from '#/text/book-detail.gen'

const say = textOf(bookDetailText)
export function formatLabel(format: BookCopy['format']) {
  return {
    paper: say('labels.paper'),
    ebook: say('labels.ebook'),
    audiobook: say('labels.audiobook'),
  }[format]
}

export function statusLabel(status: BookCopy['status']) {
  return {
    owned: say('labels.owned'),
    loaned: say('labels.loaned'),
    removed: say('labels.removed'),
  }[status]
}

export function languageLabel(language: Book['language']) {
  return languageLabels[language]
}
