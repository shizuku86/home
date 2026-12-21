import { SpaceRoute } from './sealed-space/space-route'
import type { SealedFood } from './sealed-food'

// The meal and cooking records, encrypted and kept in this tab: opened by
// the SealedFoodProvider, and reached by the meals page through here.

export const foodRoute = new SpaceRoute<SealedFood>({
  locked: 'パスワードを入力すると、食事・自炊の記録を表示できます。',
  notOpened: '記録を開けませんでした。ページを再読み込みしてください。',
})

/** The URL an <img> shows for a photo, opened here. */
export async function foodPhotoUrl(url: string) {
  return (await foodRoute.open()).photoUrl(url)
}
