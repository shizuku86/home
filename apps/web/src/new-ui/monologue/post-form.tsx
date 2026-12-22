import { useState } from 'react'

import { Avatar } from '#/components/avatar'
import { lengthOf } from '#/components/monologue/post-text-field'
import { savePost } from '#/components/monologue/save-post'
import { usePhotoChanges } from '#/components/photos/use-photo-changes'
import { maxPostLength } from '#/lib/monologue/monologue-types'
import type { Post } from '#/lib/monologue/monologue-types'
import type { SealedMonologue } from '#/lib/monologue/sealed-monologue'
import { cn } from '#/lib/utils'
import { NewButton } from '../new-button'
import { AddPhotos, ChosenPhotos } from './post-photos'

import { textOf } from '#/lib/text/text'
import newMonologueText from '#/text/new-monologue.gen'

const say = textOf(newMonologueText)

/** Runs a saving on the open posts: true once done. */
export type SendPost = (
  work: (monologue: SealedMonologue) => Promise<unknown>,
) => Promise<boolean>

/** Left of the count of characters, the most that is not yet shown. */
const countFrom = 200

/**
 * Writing a post, as Twitter's box: the writer's icon on the left, the
 * text growing as it is written, the photos chosen, then adding photos,
 * how many characters are left near the end, and the button that sends.
 * A new post (or answer) is made once under one id, so sending again
 * after a photo failed sends only the rest; `editing` rewrites a post.
 */
export function PostForm({
  writer,
  label,
  placeholder,
  send,
  sending,
  busy,
  editing,
  replyTo,
  autoFocus,
  onSend,
  onDone,
}: {
  /** The writer's icon, shown on the left; none in a window. */
  writer?: { name: string; icon: string | null | undefined }
  /** The field's name, read aloud. */
  label: string
  placeholder: string
  /** The button's name, such as 投稿する. */
  send: string
  /** The button's name while it sends, such as 投稿中…. */
  sending: string
  busy: boolean
  /** The post rewritten; a new one without it. */
  editing?: Post
  /** The post a new one answers. */
  replyTo?: string
  autoFocus?: boolean
  onSend: SendPost
  /** Once all of it is saved. */
  onDone: () => void
}) {
  const [text, setText] = useState(editing?.text ?? '')
  const [id] = useState(() => editing?.id ?? crypto.randomUUID())
  const [revision] = useState(() => crypto.randomUUID())
  const [saved, setSaved] = useState<Post | undefined>(editing)
  const [working, setWorking] = useState(false)
  const photos = usePhotoChanges(editing?.photos ?? [])
  const empty = !text.trim() && !photos.kept.length && !photos.added.length
  const length = lengthOf(text)
  const over = length > maxPostLength
  const left = maxPostLength - length
  return (
    <form
      className="flex gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (empty || over || working) return
        const changes = photos.changes()
        setWorking(true)
        void onSend((monologue) =>
          savePost(monologue, {
            id,
            saved,
            text,
            replyTo: editing ? undefined : replyTo,
            revision: editing && revision,
            photos: changes,
            button: send,
            onPostSaved: setSaved,
          }),
        ).then((done) => {
          setWorking(false)
          if (done) onDone()
        })
      }}
    >
      {writer && (
        <Avatar
          name={writer.name}
          url={writer.icon}
          className="size-10 bg-n-surface text-n-sm text-n-muted"
        />
      )}
      <div className="min-w-0 flex-1">
        <fieldset disabled={busy}>
          <label className="block">
            <span className="sr-only">{label}</span>
            <textarea
              aria-invalid={over || undefined}
              autoFocus={autoFocus}
              placeholder={placeholder}
              value={text}
              onChange={(event) => setText(event.target.value)}
              className="block max-h-[50dvh] min-h-[3lh] w-full resize-none bg-transparent py-2 text-n-lg leading-[1.6] [field-sizing:content] outline-none placeholder:text-n-muted"
            />
          </label>
          <ChosenPhotos photos={photos} />
        </fieldset>
        {photos.error && (
          <p role="alert" className="mt-2 text-n-sm text-n-danger">
            {photos.error}
          </p>
        )}
        <div className="mt-2 flex items-center justify-between gap-3 border-t border-n-line pt-2">
          <fieldset disabled={busy}>
            <AddPhotos photos={photos} />
          </fieldset>
          <div className="flex items-center gap-3">
            <span
              aria-live="polite"
              className={cn(
                'text-n-xs tabular-nums',
                over ? 'font-bold text-n-danger' : 'text-n-muted',
                left > countFrom && 'invisible',
              )}
            >
              {over
                ? say('count.over', { count: (-left).toLocaleString() })
                : say('count.left', { count: left.toLocaleString() })}
            </span>
            <NewButton
              type="submit"
              disabled={busy || photos.preparing || empty || over}
              className="h-9 px-4"
            >
              {working ? sending : send}
            </NewButton>
          </div>
        </div>
      </div>
    </form>
  )
}
