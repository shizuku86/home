import { useState } from 'react'

import { PhotoFields } from '#/components/photos/photo-fields'
import { usePhotoChanges } from '#/components/photos/use-photo-changes'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { monologuePhotoUrl } from '#/lib/monologue/monologue-route'
import { maxPostLength } from '#/lib/monologue/monologue-types'
import type { Post } from '#/lib/monologue/monologue-types'
import type { SealedMonologue } from '#/lib/monologue/sealed-monologue'
import { postTimeText } from '#/lib/monologue/post-time'
import { PostTextField, lengthOf } from './post-text-field'
import { savePost } from './save-post'

const button = '保存'

/** Rewriting a post and its photos, in a window over the page. */
export function PostEditDialog({
  post,
  busy,
  onSave,
  onClose,
}: {
  post: Post
  busy: boolean
  /** Runs the saving on the open posts: true once done. */
  onSave: (
    work: (monologue: SealedMonologue) => Promise<unknown>,
  ) => Promise<boolean>
  onClose: () => void
}) {
  const [text, setText] = useState(post.text)
  const [saved, setSaved] = useState(post)
  const [saving, setSaving] = useState(false)
  const photos = usePhotoChanges(post.photos)
  const empty = !text.trim() && !photos.kept.length && !photos.added.length
  const over = lengthOf(text) > maxPostLength
  const formId = `post-edit-${post.id}`
  return (
    <Dialog
      open
      closable={!saving}
      title="投稿を編集"
      description={postTimeText(post.createdAt)}
      onClose={onClose}
      footer={
        <Button
          form={formId}
          type="submit"
          disabled={busy || photos.preparing || empty || over}
        >
          {saving ? '保存中…' : button}
        </Button>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault()
          if (empty || over) return
          const changes = photos.changes()
          setSaving(true)
          void onSave((monologue) =>
            savePost(monologue, {
              id: post.id,
              saved,
              text,
              photos: changes,
              button,
              onPostSaved: setSaved,
            }),
          ).then((done) => {
            setSaving(false)
            if (done) onClose()
          })
        }}
      >
        <fieldset disabled={busy}>
          <PostTextField label="投稿の内容" value={text} onChange={setText} />
        </fieldset>
        <PhotoFields
          busy={busy}
          open={monologuePhotoUrl}
          photos={photos}
          saveLabel={button}
        />
      </form>
    </Dialog>
  )
}
