import { defaultSort } from '../../../../shared/book-order'
import type { BookSort } from '../../../../shared/book-order'

export type TableColumn =
  | 'title'
  | 'series'
  | 'label'
  | 'authors'
  | 'publisher'
  | 'published'
  | 'status'
  | 'genres'
  | 'rating'
  | 'location'
  | 'copies'
  | 'added'
  | 'updated'

const baseColumns: TableColumn[] = [
  'title',
  'series',
  'label',
  'authors',
  'publisher',
  'published',
  'status',
  'genres',
  'rating',
  'location',
  'copies',
]

/** The column each sort orders by, when it is not the title or series. */
const sortColumn: Partial<Record<BookSort, TableColumn>> = {
  unreadFirst: 'status',
  readingFirst: 'status',
  rating: 'rating',
  added: 'added',
  updated: 'updated',
  published: 'published',
}

/**
 * Table columns for a sort: the title always comes first, and the column the
 * sort orders by right after it, so on a narrow screen the score or date is
 * seen beside the title without scrolling sideways. 登録日 and 更新日 appear
 * only when sorting by them.
 */
export function tableColumns(sort: BookSort = defaultSort): TableColumn[] {
  const lead = sortColumn[sort]
  if (!lead) return baseColumns
  return [
    'title',
    lead,
    ...baseColumns.filter((column) => column !== 'title' && column !== lead),
  ]
}
