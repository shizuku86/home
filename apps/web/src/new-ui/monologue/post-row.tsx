import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { History, MessageCircle, Pencil, Trash2 } from 'lucide-react'

import { Avatar } from '#/components/avatar'
import type { Post } from '#/lib/monologue/monologue-types'
import { postTimeText } from '#/lib/monologue/post-time'
import { cn } from '#/lib/utils'
import { NewMoreMenu } from '../new-more-menu'
import { useOpenMonologue } from './monologue-context'
import {
  DeleteDialog,
  EditDialog,
  HistoryDialog,
  ReplyDialog,
} from './post-dialogs'
import { PostMarkBox } from './post-mark-box'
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
  const { threads, writer, busy } = useOpenMonologue()
  const navigate = useNavigate()
  const when = postTimeText(post.createdAt)
  const label = say('post.label', { when })
  const [open, setOpen] = useState<'reply' | 'edit' | 'history' | 'delete'>()
  const close = () => setOpen(undefined)
  const edits = post.history.length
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
        className={cn(
          // On a phone the ID gives way before the name.
          'shrink-[999] truncate text-n-muted',
          !writer.handle && 'invisible',
        )}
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
  // At the top right, as Twitter's ⋯; each item opens its own window.
  const more = (
    <NewMoreMenu
      label={say('post.more-label', { when })}
      disabled={busy}
      className="-my-2 -mr-2 ml-auto"
      items={[
        {
          name: say('post.edit'),
          icon: Pencil,
          onChoose: () => setOpen('edit'),
        },
        ...(edits
          ? [
              {
                name: say('history.title'),
                icon: History,
                onChoose: () => setOpen('history'),
              },
            ]
          : []),
        {
          name: say('post.delete'),
          icon: Trash2,
          danger: true,
          onChoose: () => setOpen('delete'),
        },
      ]}
    />
  )
  const edited = edits > 0 && (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={say('history.open-label', { when, count: edits })}
      onClick={() => setOpen('history')}
      className="mt-1 block rounded-sm text-n-xs text-n-muted hover:underline focus-visible:outline-2 focus-visible:outline-n-accent"
    >
      {say('history.open', { count: edits })}
    </button>
  )
  const windows = (
    <>
      {open === 'reply' && <ReplyDialog post={post} onClose={close} />}
      {open === 'edit' && <EditDialog post={post} onClose={close} />}
      {open === 'history' && <HistoryDialog post={post} onClose={close} />}
      {open === 'delete' && (
        <DeleteDialog post={post} onClose={close} onDeleted={onDeleted} />
      )}
    </>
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
          {more}
        </div>
        {text}
        <PostPhotoGrid photos={post.photos} label={label} />
        <p className="mt-3 border-b border-n-line pb-3 text-n-sm text-n-muted">
          <time dateTime={post.createdAt}>{when}</time>
          {edited}
        </p>
        <PostActions
          post={post}
          when={when}
          onReply={() => setOpen('reply')}
          spread
        />
        {windows}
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
              if (
                target.closest('a, button, input, label, dialog, [role=menu]')
              )
                return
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
        <div className="flex items-center gap-2">
          {names}
          {look === 'row' && more}
        </div>
        {text}
        <PostPhotoGrid photos={post.photos} label={label} />
        {look === 'row' && (
          <>
            {edited}
            <PostActions
              post={post}
              when={when}
              onReply={() => setOpen('reply')}
            />
            {windows}
          </>
        )}
      </div>
    </article>
  )
}

/**
 * What can be done to a post, as Twitter's row of icons: answering opens
 * its own window; いいね and ブックマーク are put on and taken off.
 */
function PostActions({
  post,
  when,
  spread = false,
  onReply,
}: {
  post: Post
  when: string
  /** Across the width with lines around, as under a thread's post. */
  spread?: boolean
  onReply: () => void
}) {
  const { threads, busy } = useOpenMonologue()
  const replies = threads.repliesOf(post.id).length
  return (
    <div
      className={cn(
        'flex',
        spread
          ? 'justify-around border-b border-n-line py-1'
          : '-ml-2 max-w-[420px] justify-between py-1',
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
        title={say('reply')}
        disabled={busy}
        onClick={onReply}
        className="inline-flex h-9 min-w-14 items-center gap-1.5 rounded-full px-2 text-n-sm text-n-muted hover:bg-n-accent/10 hover:text-n-accent focus-visible:outline-2 focus-visible:outline-n-accent"
      >
        <MessageCircle aria-hidden="true" className="size-[18px]" />
        {replies > 0 && <span className="tabular-nums">{replies}</span>}
      </button>
      <PostMarkBox post={post} mark="liked" when={when} />
      <PostMarkBox post={post} mark="bookmarked" when={when} />
    </div>
  )
}
