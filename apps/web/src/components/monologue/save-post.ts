import { savePhotoChanges } from '#/components/photos/photo-changes'
import type { PhotoChanges } from '#/components/photos/photo-changes'
import type { Post } from '#/lib/monologue/monologue-types'
import type { SealedMonologue } from '#/lib/monologue/sealed-monologue'

/**
 * Saves a post, then its photos (a photo needs the post's id). `saved` is
 * the post as last saved here, if it was: its text is written only when
 * it changed, so a second try after a failed photo sends only the rest.
 * `onPostSaved` hears of the post as soon as it is saved; `button` is what
 * sends it, named when a photo could not be sent.
 */
export async function savePost(
  monologue: SealedMonologue,
  {
    saved,
    text,
    photos,
    button,
    onPostSaved,
  }: {
    saved: Post | undefined
    text: string
    photos: PhotoChanges
    button: string
    onPostSaved: (post: Post) => void
  },
) {
  let post = saved
  if (!post) post = await monologue.post({ text })
  else if (post.text !== text) post = await monologue.edit(post, { text })
  onPostSaved(post)
  const id = post.id
  await savePhotoChanges(
    photos,
    {
      add: (blob) => monologue.addPhoto(id, blob),
      remove: (photoId) => monologue.removePhoto(id, photoId),
    },
    `投稿は保存しました。写真の一部を保存できませんでした。もう一度「${button}」を押すと、残りを保存します。`,
  )
}
