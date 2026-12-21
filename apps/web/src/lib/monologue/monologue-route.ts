import { SpaceRoute } from '../sealed-space/space-route'
import type { SealedMonologue } from './sealed-monologue'
import monologueText from '../../text/monologue.gen'
import { textOf } from '../text/text'

const say = textOf(monologueText)

// The ひとりごと posts, encrypted and opened in this tab by the
// SealedMonologueProvider; the page reaches them through here.

export const monologueRoute = new SpaceRoute<SealedMonologue>({
  locked: say('locked'),
  notOpened: say('not-opened'),
})

/** The URL an <img> shows for a post's photo, opened here. */
export async function monologuePhotoUrl(url: string) {
  return (await monologueRoute.open()).photoUrl(url)
}
