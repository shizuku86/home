import { SpaceRoute } from '../sealed-space/space-route'
import type { SealedMonologue } from './sealed-monologue'

// The ひとりごと posts, encrypted and opened in this tab by the
// SealedMonologueProvider; the page reaches them through here.

export const monologueRoute = new SpaceRoute<SealedMonologue>({
  locked: 'パスワードを入力すると、ひとりごとを表示できます。',
  notOpened: '投稿を開けませんでした。ページを再読み込みしてください。',
})

/** The URL an <img> shows for a post's photo, opened here. */
export async function monologuePhotoUrl(url: string) {
  return (await monologueRoute.open()).photoUrl(url)
}
