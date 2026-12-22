import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { MessageCircle, Pencil, Trash2 } from 'lucide-react'

import { Avatar } from '#/components/avatar'
import type { Post } from '#/lib/monologue/monologue-types'
import { postTimeText } from '#/lib/monologue/post-time'
import { cn } from '#/lib/utils'
import { useOpenMonologue } from './monologue-context'
import { DeleteDialog, EditDialog, ReplyDialog } from './post-dialogs'
import { PostPhotoGrid } from './post-photos'

import { textOf } from '#/lib/text/text'
import newMonologueText from '#/text/new-monologue.gen'
import newProfileText from '#/text/new-profile.gen'

const say = textOf(newMonologueText)
const profile = textOf(newProfileText)

/** Where a post's thread opens. */
export const threadPath = '/new/profile/monologue/$postId'

/**
 * One post, as Twitter shows a post:
 * - `row`: in a list, the icon on the left, then the name, the ID and
 *   when, the text, the photos and what can be done; pressing it opens
 *   its thread. A line joins its icon to the posts of the same thread
 *   above (`joinedAbove`) and below (`joinedBelow`).
 * - `focus`: the post a thread is about, its text larger, when written in
 *   full under it.
 * - `above`: the post being answered, over the answer, nothing to press.
 */
export function PostRow({
  post,
  look = 'row',
  joinedAbove = false,
  joinedBelow = false,
  onDeleted,
}: {
  post: Post
  look?: 'row' | 'focus' | 'above'
  joinedAbove?: boolean
  joinedBelow?: boolean
  /** Once this post is deleted (a thread leaves its page). */
  onDeleted?: () => void
}) {
  const { threads, writer } = useOpenMonologue()
  const navigate = useNavigate()
  const when = postTimeText(post.createdAt)
  const label = say('post.label', { when })
  const gone = threads.answersGone(post)
  const avatar = (
    <Avatar
      name={writer.name}
      url={writer.icon}
      className="size-10 bg-n-surface text-n-sm text-n-muted"
    />
  )
  const names = (
    <div className="flex min-w-0 items-baseline gap-1 leading-tight">
      <span className="truncate font-bold">{writer.name}</span>
      <span
        className={cn('truncate text-n-muted', !writer.handle && 'invisible')}
      >
        {profile('handle', { handle: writer.handle ?? 'id' })}
      </span>
      {look !== 'focus' && (
        <>
          <span aria-hidden="true" className="text-n-muted">
            ·
          </span>
          {look === 'row' ? (
            <Link
              to={threadPath}
              params={{ postId: post.id }}
              className="shrink-0 text-n-muted hover:underline focus-visible:outline-2 focus-visible:outline-n-accent"
            >
              <time dateTime={post.createdAt}>{when}</time>
            </Link>
          ) : (
            <time dateTime={post.createdAt} className="shrink-0 text-n-muted">
              {when}
            </time>
          )}
        </>
      )}
    </div>
  )
  const goneNote = gone && (
    <p className="text-n-xs text-n-muted">{say('answers-gone')}</p>
  )
  const text = post.text && (
    <p
      className={cn(
        'leading-[1.6] break-words whitespace-pre-wrap [overflow-wrap:anywhere]',
        look === 'focus' ? 'mt-3 text-n-lg' : 'mt-0.5',
        look === 'above' && 'line-clamp-4',
      )}
    >
      {post.text}
    </p>
  )

  if (look === 'focus')
    return (
      <article aria-label={label} className="px-4 pt-3">
        {goneNote}
        <div className="flex items-center gap-3">
          {avatar}
          {names}
        </div>
        {text}
        <PostPhotoGrid photos={post.photos} label={label} />
        <p className="mt-3 border-b border-n-line pb-3 text-n-sm text-n-muted">
          <time dateTime={post.createdAt}>{when}</time>
        </p>
        <PostActions post={post} when={when} onDeleted={onDeleted} spread />
      </article>
    )

  return (
    <article
      aria-label={label}
      className={cn(
        'flex gap-3',
        look === 'row' && 'cursor-pointer px-4 hover:bg-n-surface/60',
      )}
      // Pressing the post opens its thread, as Twitter's, except on what
      // has its own action, and when text is being selected.
      onClick={
        look === 'row'
          ? (event) => {
              const target = event.target as HTMLElement
              if (target.closest('a, button, input, label, dialog')) return
              if (window.getSelection()?.toString()) return
              void navigate({ to: threadPath, params: { postId: post.id } })
            }
          : undefined
      }
    >
      <div className="flex flex-col items-center">
        <div
          aria-hidden="true"
          className={cn(
            'h-2 w-0.5',
            joinedAbove ? 'bg-n-line' : 'bg-transparent',
            look === 'above' && 'h-0',
          )}
        />
        {avatar}
        <div
          aria-hidden="true"
          className={cn(
            'mt-1 w-0.5 flex-1',
            joinedBelow || look === 'above' ? 'bg-n-line' : 'bg-transparent',
          )}
        />
      </div>
      <div
        className={cn('min-w-0 flex-1', look === 'row' ? 'pt-2 pb-1' : 'pb-4')}
      >
        {goneNote}
        {names}
        {text}
        <PostPhotoGrid photos={post.photos} label={label} />
        {look === 'row' && (
          <PostActions post={post} when={when} onDeleted={onDeleted} />
        )}
      </div>
    </article>
  )
}

/**
 * What can be done to a post, as Twitter's row of icons: each button
 * opens its own window (answering, editing, deleting) and does nothing
 * else.
 */
function PostActions({
  post,
  when,
  spread = false,
  onDeleted,
}: {
  post: Post
  when: string
  /** Across the width with lines around, as under a thread's post. */
  spread?: boolean
  onDeleted?: () => void
}) {
  const { threads, busy } = useOpenMonologue()
  const [open, setOpen] = useState<'reply' | 'edit' | 'delete'>()
  const replies = threads.repliesOf(post.id).length
  const button =
    'group inline-flex h-9 min-w-20 items-center gap-1.5 rounded-full pr-3 pl-2 text-n-sm text-n-muted focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-50'
  return (
    <div
      className={cn(
        'flex',
        spread
          ? 'justify-around border-b border-n-line py-1'
          : '-ml-2 gap-4 py-1',
      )}
    >
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={
          replies
            ? say('reply-label-count', { when, count: replies })
            : say('reply-label', { when })
        }
        disabled={busy}
        onClick={() => setOpen('reply')}
        className={cn(button, 'hover:bg-n-accent/10 hover:text-n-accent')}
      >
        <MessageCircle aria-hidden="true" className="size-[18px]" />
        {say('reply')}
        {replies > 0 && <span className="tabular-nums">{replies}</span>}
      </button>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={say('post.edit-label', { when })}
        disabled={busy}
        onClick={() => setOpen('edit')}
        className={cn(button, 'hover:bg-n-accent/10 hover:text-n-accent')}
      >
        <Pencil aria-hidden="true" className="size-[18px]" />
        {say('post.edit')}
      </button>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={say('post.delete-label', { when })}
        disabled={busy}
        onClick={() => setOpen('delete')}
        className={cn(button, 'hover:bg-n-danger/10 hover:text-n-danger')}
      >
        <Trash2 aria-hidden="true" className="size-[18px]" />
        {say('post.delete')}
      </button>
      {open === 'reply' && (
        <ReplyDialog post={post} onClose={() => setOpen(undefined)} />
      )}
      {open === 'edit' && (
        <EditDialog post={post} onClose={() => setOpen(undefined)} />
      )}
      {open === 'delete' && (
        <DeleteDialog
          post={post}
          onClose={() => setOpen(undefined)}
          onDeleted={onDeleted}
        />
      )}
    </div>
  )
}
