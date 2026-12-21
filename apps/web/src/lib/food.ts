import { SpaceRoute } from './sealed-space/space-route'
import type { SealedFood } from './sealed-food'

import { textOf } from './text/text'
import appText from '../text/app.gen'

const say = textOf(appText)
// The meal and cooking records, encrypted and kept in this tab: opened by
// the SealedFoodProvider, and reached by the meals page through here.

export const foodRoute = new SpaceRoute<SealedFood>({
  get locked() {
    return say('food.locked')
  },
  get notOpened() {
    return say('food.not-opened')
  },
})

/** The URL an <img> shows for a photo, opened here. */
export async function foodPhotoUrl(url: string) {
  return (await foodRoute.open()).photoUrl(url)
}
