import {
  bookGenreLabels,
  readingStatusLabels,
} from '../../../../shared/book-classification'
import type {
  BookGenre,
  ReadingStatus,
} from '../../../../shared/book-classification'
import { emptyPrice, formatPrice, priceValue } from '#/components/price-input'
import type { PriceDraft } from '#/components/price-input'
import { authorsForRequest, formatAuthors } from '#/components/author-input'
import type { Contributor } from '../../../../shared/book-contributors'
import { languageLabels } from '#/lib/books/book-language'
import type { Language } from '#/lib/books/book-language'
import { textFields } from './bulk-fields'
import type { Field, TextField } from './bulk-fields'

import { textOf } from '#/lib/text/text'
import bookBulkEditText from '#/text/book-bulk-edit.gen'

const say = textOf(bookBulkEditText)
/** What the chosen settings become, as typed so far. */
export interface Draft {
  text: Record<TextField, string>
  status: ReadingStatus
  price: PriceDraft
  approve: boolean
  visible: boolean
  genres: BookGenre[]
  language: Language
  /** Every chosen book's authors become these. */
  authors: Contributor[]
}

export const emptyDraft: Draft = {
  text: {
    locationName: '',
    temporaryLocation: '',
    seriesName: '',
    publisher: '',
    label: '',
    addTags: '',
    removeTags: '',
  },
  status: 'finished',
  price: emptyPrice,
  approve: true,
  visible: true,
  genres: [],
  language: 'ja',
  authors: [
    {
      name: '',
      get role() {
        return say('bulk-fields.authors')
      },
    },
  ],
}

/** `漫画, 少年` or `漫画、少年`: several tags at once. */
export function tagList(text: string) {
  return [
    ...new Set(
      text
        .split(/[,、，]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ]
}

/** What one field becomes, in words: `読書状態：読了`. */
export function summary(field: Field, draft: Draft) {
  const text = textFields.has(field)
    ? draft.text[field as TextField].trim()
    : ''
  switch (field) {
    case 'readingStatus':
      return readingStatusLabels[draft.status]
    case 'visibility':
      return draft.visible
        ? say('bulk-fields.visibility')
        : say('bulk-draft.message')
    case 'coverApproved':
      return draft.approve
        ? say('bulk-draft.message-2')
        : say('bulk-draft.message-3')
    case 'purchasePrice': {
      const value = priceValue(draft.price)
      return value == null ? say('bulk-draft.message-4') : formatPrice(value)
    }
    case 'genres':
      return (
        draft.genres
          .map((genre) => bookGenreLabels[genre])
          .join(say('bulk-draft.join')) || say('bulk-draft.message-5')
      )
    case 'language':
      return languageLabels[draft.language]
    case 'authors':
      return (
        formatAuthors(authorsForRequest(draft.authors)) ||
        say('bulk-draft.message-5')
      )
    case 'addTags':
      return say('bulk-draft.message-6', {
        join: tagList(text)
          .map((tag) => say('bulk-draft.text', { tag }))
          .join(''),
      })
    case 'removeTags':
      return say('bulk-draft.message-7', {
        join: tagList(text)
          .map((tag) => say('bulk-draft.text', { tag }))
          .join(''),
      })
    case 'temporaryLocation':
      return text
        ? say('bulk-draft.message-8', { text })
        : say('bulk-draft.message-9')
    default:
      return text
        ? say('bulk-draft.message-8', { text })
        : say('bulk-draft.message-10')
  }
}

/** The request's `changes` for the chosen fields. */
export function changesOf(chosen: Field[], draft: Draft) {
  const changes: Record<string, unknown> = {}
  for (const field of chosen) {
    switch (field) {
      case 'readingStatus':
        changes.readingStatus = draft.status
        break
      case 'visibility':
        changes.visibility = draft.visible ? 'public' : 'private'
        break
      case 'coverApproved':
        changes.coverApproved = draft.approve
        break
      case 'purchasePrice':
        changes.purchasePrice = priceValue(draft.price)
        break
      case 'genres':
        changes.genres = draft.genres
        break
      case 'language':
        changes.language = draft.language
        break
      case 'authors':
        changes.authors = authorsForRequest(draft.authors)
        break
      case 'addTags':
      case 'removeTags':
        changes[field] = tagList(draft.text[field])
        break
      default:
        changes[field] = draft.text[field].trim() || null
    }
  }
  return changes
}

/**
 * The chosen fields the draft would empty on every book: easy to do by
 * mistake, so asked about first. A tag change or 元の場所に戻す empties
 * nothing.
 */
export function emptiedFields(chosen: Field[], draft: Draft) {
  return chosen.filter((field) =>
    field === 'purchasePrice'
      ? priceValue(draft.price) === null
      : field === 'genres'
        ? draft.genres.length === 0
        : field === 'authors'
          ? authorsForRequest(draft.authors).length === 0
          : textFields.has(field) &&
            field !== 'temporaryLocation' &&
            field !== 'addTags' &&
            field !== 'removeTags' &&
            !draft.text[field as TextField].trim(),
  )
}

/** A tag field chosen without any tag typed: nothing to apply yet. */
export const missingTags = (chosen: Field[], draft: Draft) =>
  chosen.some(
    (field) =>
      (field === 'addTags' || field === 'removeTags') &&
      tagList(draft.text[field]).length === 0,
  )
