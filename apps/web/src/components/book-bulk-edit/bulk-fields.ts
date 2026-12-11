/**
 * The settings that can be changed for many books at once, in the order
 * shown. Several can be changed together.
 */
export const fields = {
  readingStatus: '読書状態',
  visibility: '公開',
  locationName: 'しまっている場所',
  temporaryLocation: '一時的な場所',
  seriesName: 'シリーズ',
  authors: '著者',
  publisher: '出版社',
  label: 'レーベル',
  genres: 'ジャンル',
  language: '言語',
  addTags: 'タグを追加',
  removeTags: 'タグを外す',
  purchasePrice: '購入価格',
  coverApproved: '書影の判定',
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
