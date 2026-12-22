import { savePhotoChanges } from '#/components/photos/photo-changes'
import type { PhotoChanges } from '#/components/photos/photo-changes'
import type { Post } from '#/lib/monologue/monologue-types'
import type { SealedMonologue } from '#/lib/monologue/sealed-monologue'
import monologueText from '#/text/monologue.gen'
import { textOf } from '#/lib/text/text'

const say = textOf(monologueText)

/**
 * Saves a post, then its photos (a photo needs the post's id). `id` is
 * made once for a new post, so a try whose answer was lost is not written
 * twice. `saved` is
 * the post as last saved here, if it was: its text is written only when
 * it changed, so a second try after a failed photo sends only the rest.
 * `onPostSaved` hears of the post as soon as it is saved; `button` is what
 * sends it, named when a photo could not be sent.
 */
export async function savePost(
  monologue: SealedMonologue,
  {
    id,
    saved,
    text,
    replyTo,
    revision,
    photos,
    button,
    onPostSaved,
  }: {
    /** The new post's id, the same on each try. */
    id: string
    /** The post a new one answers, if it is an answer. */
    replyTo?: string
    /**
     * The edit's id, the same on each try, when a post is rewritten: its
     * steps make one entry in the post's history. None for a new post.
     */
    revision?: string
    saved: Post | undefined
    text: string
    photos: PhotoChanges
    button: string
    onPostSaved: (post: Post) => void
  },
) {
  let post = saved ?? (await monologue.post({ id, text, replyTo }))
  // Written before with other text (or edited here since).
  if (post.text !== text) post = await monologue.edit(post, { text, revision })
  onPostSaved(post)
  await savePhotoChanges(
    photos,
    {
      add: (blob) => monologue.addPhoto(id, blob, revision),
      remove: (photoId) => monologue.removePhoto(id, photoId, revision),
    },
    say('photos-unsent', { button }),
  )
}
