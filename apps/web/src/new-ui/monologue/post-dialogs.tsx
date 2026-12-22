import { useState } from 'react'

import type { Post } from '#/lib/monologue/monologue-types'
import { postTimeText } from '#/lib/monologue/post-time'
import { NewButton } from '../new-button'
import { NewDialog } from '../new-dialog'
import { useOpenMonologue } from './monologue-context'
import { PostForm } from './post-form'
import type { SendPost } from './post-form'
import { PostPhotoGrid } from './post-photos'
import { PostRow } from './post-row'

import { textOf } from '#/lib/text/text'
import newMonologueText from '#/text/new-monologue.gen'

const say = textOf(newMonologueText)

/**
 * A change sent from a window: the page's own runner, and what it said,
 * shown in the window (the page's message is hidden behind it) once the
 * window has tried.
 */
function useWindowSend(messages: { done: string; failed: string }) {
  const open = useOpenMonologue()
  const [tried, setTried] = useState(false)
  const send: SendPost = (work) => {
    setTried(true)
    return open.change(work, messages)
  }
  return { open, send, error: tried ? open.error : '' }
}

function WindowError({ error }: { error: string }) {
  if (!error) return null
  return (
    <p role="alert" className="mt-3 text-n-sm text-n-danger">
      {error}
    </p>
  )
}

/** Answering a post, as Twitter's: the post above, the answer below. */
export function ReplyDialog({
  post,
  onClose,
}: {
  post: Post
  onClose: () => void
}) {
  const { open, send, error } = useWindowSend({
    done: say('replied'),
    failed: say('reply.failed'),
  })
  const [sending, setSending] = useState(false)
  return (
    <NewDialog title={say('reply.title')} closable={!sending} onClose={onClose}>
      <section aria-label={say('reply.to')}>
        <PostRow post={post} look="above" />
      </section>
      <PostForm
        autoFocus
        writer={open.writer}
        label={say('reply.field')}
        placeholder={say('reply.placeholder')}
        send={say('reply.send')}
        sending={say('compose.sending')}
        busy={open.busy}
        replyTo={post.id}
        onSend={(work) => {
          setSending(true)
          return send(work).finally(() => setSending(false))
        }}
        onDone={onClose}
      />
      <WindowError error={error} />
    </NewDialog>
  )
}

/** Rewriting a post and its photos. */
export function EditDialog({
  post,
  onClose,
}: {
  post: Post
  onClose: () => void
}) {
  const { open, send, error } = useWindowSend({
    done: say('saved'),
    failed: say('save-failed'),
  })
  const [saving, setSaving] = useState(false)
  return (
    <NewDialog
      title={say('edit.title')}
      description={postTimeText(post.createdAt)}
      closable={!saving}
      onClose={onClose}
    >
      <PostForm
        autoFocus
        editing={post}
        label={say('edit.field')}
        placeholder={say('compose.placeholder')}
        send={say('edit.save')}
        sending={say('edit.saving')}
        busy={open.busy}
        onSend={(work) => {
          setSaving(true)
          return send(work).finally(() => setSaving(false))
        }}
        onDone={onClose}
      />
      <WindowError error={error} />
    </NewDialog>
  )
}

/** Everything a post has been, the newest first, what it is now on top. */
export function HistoryDialog({
  post,
  onClose,
}: {
  post: Post
  onClose: () => void
}) {
  const versions = [
    ...post.history,
    { text: post.text, photos: post.photos, at: post.updatedAt },
  ].reverse()
  return (
    <NewDialog
      title={say('history.title')}
      description={say('post.label', { when: postTimeText(post.createdAt) })}
      onClose={onClose}
    >
      <ol className="-mx-4 -my-3">
        {versions.map((version, index) => {
          const when = postTimeText(version.at)
          return (
            <li
              key={versions.length - index}
              className="border-b border-n-line px-4 py-3 last:border-b-0"
            >
              <p className="flex gap-2 text-n-sm text-n-muted">
                <time dateTime={version.at}>{when}</time>
                {index === 0 && (
                  <span className="font-bold text-n-ink">
                    {say('history.now')}
                  </span>
                )}
                {index === versions.length - 1 && (
                  <span>{say('history.first')}</span>
                )}
              </p>
              {version.text && (
                <p className="mt-1 leading-[1.6] break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {version.text}
                </p>
              )}
              <PostPhotoGrid
                photos={version.photos}
                label={say('history.version', { when })}
              />
            </li>
          )
        })}
      </ol>
    </NewDialog>
  )
}

/**
 * Asking before a post is deleted, its photos too. While it deletes,
 * nothing closes the window; a failure keeps it open to try again.
 */
export function DeleteDialog({
  post,
  onClose,
  onDeleted,
}: {
  post: Post
  onClose: () => void
  onDeleted?: () => void
}) {
  const { send, error } = useWindowSend({
    done: say('deleted'),
    failed: say('delete-failed'),
  })
  const [deleting, setDeleting] = useState(false)
  const when = postTimeText(post.createdAt)
  return (
    <NewDialog
      title={say('delete.title')}
      closable={!deleting}
      onClose={onClose}
      footer={
        <NewButton
          disabled={deleting}
          className="bg-n-danger text-white hover:bg-n-danger hover:opacity-85"
          onClick={() => {
            setDeleting(true)
            void send((m) => m.remove(post)).then((deleted) => {
              setDeleting(false)
              if (!deleted) return
              onClose()
              onDeleted?.()
            })
          }}
        >
          {deleting ? say('delete.working') : say('delete.confirm')}
        </NewButton>
      }
    >
      <p className="leading-[1.6]">{say('delete.body', { when })}</p>
      <WindowError error={error} />
    </NewDialog>
  )
}
