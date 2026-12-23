import { fallbackListDefaults } from '../../../../shared/list-view'
import type { ListDefaults } from '../../../../shared/list-view'

/**
 * How the new library opens where the user has kept no defaults: each
 * series once, as the current page shows it. The settings show the same.
 */
export const newLibraryDefaults: ListDefaults = {
  ...fallbackListDefaults,
  group: 'series',
}
