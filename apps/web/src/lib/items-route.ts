import { SpaceRoute } from './sealed-space/space-route'
import type { SealedItems } from './sealed-items'

// The items (日用品・食品), encrypted and kept in this tab: opened by the
// SealedItemsProvider, and reached by the items page through here.

export const itemsRoute = new SpaceRoute<SealedItems>({
  locked: 'パスワードを入力すると、日用品・食品を表示できます。',
  notOpened: '記録を開けませんでした。ページを再読み込みしてください。',
})
