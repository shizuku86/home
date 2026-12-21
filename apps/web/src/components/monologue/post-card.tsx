import { useState } from 'react'
import { Pencil } from 'lucide-react'

import { PhotoStrip } from '#/components/photos/photo-strip'
import { DeleteRecord } from '#/components/records/delete-record'
import { Button } from '#/components/ui/button'
import { monologuePhotoUrl } from '#/lib/monologue/monologue-route'
import type { Post } from '#/lib/monologue/monologue-types'
import type { SealedMonologue } from '#/lib/monologue/sealed-monologue'
import { postTimeText } from '#/lib/monologue/post-time'
import { PostEditDialog } from './post-edit-dialog'

/** One post: when, what, its photos, and editing or deleting it. */
export function PostCard({
  post,
  busy,
  onChange,
}: {
  post: Post
  busy: boolean
  /** Runs a change on the open posts: true once done. */
  onChange: (
    work: (monologue: SealedMonologue) => Promise<unknown>,
    messages: { done: string; failed: string },
  ) => Promise<boolean>
}) {
  const [editing, setEditing] = useState(false)
  const when = postTimeText(post.createdAt)
  return (
    <article className="px-5 py-4">
      <time className="text-sm text-muted-foreground" dateTime={post.createdAt}>
        {when}
      </time>
      {post.text && (
        <p className="mt-1.5 break-words whitespace-pre-wrap leading-relaxed">
          {post.text}
        </p>
      )}
      {!!post.photos.length && (
        <div className="mt-3">
          <PhotoStrip
            label={`${when}の投稿`}
            open={monologuePhotoUrl}
            photos={post.photos}
          />
        </div>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <Button
          aria-haspopup="dialog"
          aria-label={`${when}の投稿を編集`}
          disabled={busy}
          size="sm"
          variant="outline"
          onClick={() => setEditing(true)}
        >
          <Pencil /> 編集
        </Button>
        <DeleteRecord
          busy={busy}
          name={`${when}の投稿`}
          onDelete={() =>
            onChange((m) => m.remove(post), {
              done: '削除しました。',
              failed: '削除できませんでした。',
            })
          }
        />
      </div>
      {editing && (
        <PostEditDialog
          busy={busy}
          post={post}
          onClose={() => setEditing(false)}
          onSave={(work) =>
            onChange(work, {
              done: '保存しました。',
              failed: '保存できませんでした。もう一度お試しください。',
            })
          }
        />
      )}
    </article>
  )
}
