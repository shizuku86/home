import { textOf } from '#/lib/text/text'
import bookBulkEditText from '#/text/book-bulk-edit.gen'

const say = textOf(bookBulkEditText)

/**
 * The settings that can be changed for many books at once, in the order
 * shown. Several can be changed together.
 */
export const fields = {
  get readingStatus() {
    return say('bulk-fields.reading-status')
  },
  get visibility() {
    return say('bulk-fields.visibility')
  },
  get locationName() {
    return say('bulk-fields.location-name')
  },
  get temporaryLocation() {
    return say('bulk-fields.temporary-location')
  },
  get seriesName() {
    return say('bulk-fields.series-name')
  },
  get authors() {
    return say('bulk-fields.authors')
  },
  get publisher() {
    return say('bulk-fields.publisher')
  },
  get label() {
    return say('bulk-fields.label')
  },
  get genres() {
    return say('bulk-fields.genres')
  },
  get language() {
    return say('bulk-fields.language')
  },
  get addTags() {
    return say('bulk-fields.add-tags')
  },
  get removeTags() {
    return say('bulk-fields.remove-tags')
  },
  get purchasePrice() {
    return say('bulk-fields.purchase-price')
  },
  get coverApproved() {
    return say('bulk-fields.cover-approved')
  },
} as const
export type Field = keyof typeof fields

/** The settings typed as text. */
export type TextField =
  | 'locationName'
  | 'temporaryLocation'
  | 'seriesName'
  | 'publisher'
  | 'label'
  | 'addTags'
  | 'removeTags'
export const textFields = new Set<Field>([
  'locationName',
  'temporaryLocation',
  'seriesName',
  'publisher',
  'label',
  'addTags',
  'removeTags',
])
