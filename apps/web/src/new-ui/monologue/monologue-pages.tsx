import { useCallback, useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'

import { useMonologue } from '#/components/monologue/use-monologue'
import { monologueRoute } from '#/lib/monologue/monologue-route'
import type { Post, PostMark } from '#/lib/monologue/monologue-types'
import { postThreads } from '#/lib/monologue/post-thread'
import { newButtonLook } from '../new-button-look'
import { NewButton } from '../new-button'
import { NewSpaceGate } from '../keys/new-space-gate'
import { useShownAccount } from '../use-shown-account'
import { MonologueContext, useOpenMonologue } from './monologue-context'
import { MonologueMessages } from './monologue-messages'
import { PostForm } from './post-form'
import { PostRow, threadPath } from './post-row'

import { textOf } from '#/lib/text/text'
import newMonologueText from '#/text/new-monologue.gen'

const say = textOf(newMonologueText)

/** Posts shown at once; more on request. */
const shownAtOnce = 30

/**
 * The posts, open and read, for what is inside: shown as written by the
 * profile's account (the posts are the same on every account, as all
 * records are).
 */
function OpenPosts({ children }: { children: React.ReactNode }) {
  const { posts, ...monologue } = useMonologue()
  const shown = useShownAccount()
  // One change at a time, in the order asked: marking several posts in a
  // row, each reads the posts again after its own.
  const last = useRef<Promise<unknown>>(Promise.resolve())
  const { change: changeNow } = monologue
  const change = useCallback<typeof changeNow>(
    (work, messages) => {
      const next = last.current.then(() => changeNow(work, messages))
      last.current = next
      return next
    },
    [changeNow],
  )
  if (!posts || !shown)
    return monologue.error ? (
      <MonologueMessages error={monologue.error} />
    ) : (
      <p role="status" className="px-4 py-12 text-center text-n-muted">
        {say('opening')}
      </p>
    )
  return (
    <MonologueContext
      value={{
        ...monologue,
        change,
        threads: postThreads(posts),
        writer: {
          name: shown.name,
          icon: shown.icon,
          handle: shown.persona?.handle,
        },
      }}
    >
      {children}
    </MonologueContext>
  )
}

/** The ひとりごと tab of the profile: the posts, written on the home. */
export function ProfileMonologue() {
  return (
    <Gate>
      <OpenPosts>
        <PostList />
      </OpenPosts>
    </Gate>
  )
}

function PostList() {
  const open = useOpenMonologue()
  return (
    <>
      <MonologueMessages error={open.error} notice={open.notice} />
      <Posts
        label={say('list.title')}
        posts={open.threads.roots}
        empty={say('list.empty')}
      />
    </>
  )
}

/** The いいね and ブックマーク tabs of the profile: the posts so marked. */
export function MarkedPosts({ mark }: { mark: PostMark }) {
  return (
    <Gate>
      <OpenPosts>
        <MarkedList key={mark} mark={mark} />
      </OpenPosts>
    </Gate>
  )
}

function MarkedList({ mark }: { mark: PostMark }) {
  const open = useOpenMonologue()
  // As they were when the tab opened: a mark taken off here leaves its
  // post in place, so a second press does not land on the next one.
  const [ids] = useState(() => open.threads.marked(mark).map(({ id }) => id))
  const posts = ids.flatMap((id) => open.threads.get(id) ?? [])
  return (
    <>
      <MonologueMessages error={open.error} notice={open.notice} />
      <Posts
        label={say(`${mark}.list`)}
        posts={posts}
        empty={say(`${mark}.empty`)}
      />
    </>
  )
}

/** Posts one under another, some at once and more on request. */
function Posts({
  label,
  posts,
  empty,
}: {
  label: string
  posts: Post[]
  /** Said when there are none. */
  empty: string
}) {
  const [shown, setShown] = useState(shownAtOnce)
  return (
    <section aria-label={label}>
      {!posts.length ? (
        <p className="px-4 py-12 text-center leading-[1.8] text-n-muted">
          {empty}
        </p>
      ) : (
        <ul>
          {posts.slice(0, shown).map((post) => (
            <li key={post.id} className="border-b border-n-line">
              <PostRow post={post} />
            </li>
          ))}
        </ul>
      )}
      {posts.length > shown && (
        <div className="px-4 py-4">
          <NewButton
            look="secondary"
            className="w-full"
            onClick={() => setShown((n) => n + shownAtOnce)}
          >
            {say('list.more', { count: shownAtOnce })}
          </NewButton>
        </div>
      )}
    </section>
  )
}

/** Writing a post, at the top of the home, as Twitter's. */
export function HomeCompose() {
  return (
    <Gate>
      <OpenPosts>
        <Compose />
      </OpenPosts>
    </Gate>
  )
}

function Compose() {
  const open = useOpenMonologue()
  // A new post starts from a new form: nothing of the last one stays.
  const [round, setRound] = useState(0)
  return (
    <>
      <section
        aria-label={say('compose.section')}
        className="border-b border-n-line px-4 pt-3 pb-2"
      >
        <PostForm
          key={round}
          writer={open.writer}
          label={say('compose.field')}
          placeholder={say('compose.placeholder')}
          send={say('compose.send')}
          sending={say('compose.sending')}
          busy={open.busy}
          onSend={(work) =>
            open.change(work, {
              done: say('compose.sent'),
              failed: say('compose.failed'),
            })
          }
          onDone={() => setRound((n) => n + 1)}
        />
        <p className="mt-1 text-n-xs text-n-muted">{say('lead')}</p>
      </section>
      <MonologueMessages
        error={open.error}
        notice={open.notice}
        link={
          <Link to="/new/profile" className="text-n-accent hover:underline">
            {say('compose.see')}
          </Link>
        }
      />
    </>
  )
}

/**
 * A post's thread, as Twitter's page of a post: the posts it answers
 * above, joined by a line, the post itself larger, writing an answer, and
 * its answers below, the oldest first.
 */
export function MonologueThread({ postId }: { postId: string }) {
  return (
    <Gate>
      <OpenPosts>
        <Thread postId={postId} />
      </OpenPosts>
    </Gate>
  )
}

function Thread({ postId }: { postId: string }) {
  const open = useOpenMonologue()
  const navigate = useNavigate()
  const [round, setRound] = useState(0)
  const post = open.threads.get(postId)
  if (!post)
    return (
      <div className="px-4 py-12 text-center">
        <p className="leading-[1.8] text-n-muted">{say('thread.missing')}</p>
        <Link
          to="/new/profile"
          className={newButtonLook('secondary', 'mt-4 h-9 px-4 text-n-sm')}
        >
          {say('thread.back')}
        </Link>
      </div>
    )
  const ancestors = open.threads.ancestorsOf(post.id)
  const replies = open.threads.repliesOf(post.id)
  const parent = ancestors.at(-1)
  return (
    <>
      <MonologueMessages error={open.error} notice={open.notice} />
      {ancestors.map((above, index) => (
        <PostRow
          key={above.id}
          post={above}
          joinedAbove={index > 0}
          joinedBelow
        />
      ))}
      <PostRow
        post={post}
        look="focus"
        onDeleted={() =>
          void navigate(
            parent
              ? { to: threadPath, params: { postId: parent.id }, replace: true }
              : { to: '/new/profile', replace: true },
          )
        }
      />
      <section
        aria-label={say('reply.title')}
        className="border-b border-n-line px-4 pt-3 pb-2"
      >
        <PostForm
          key={`${post.id}-${round}`}
          writer={open.writer}
          label={say('reply.field')}
          placeholder={say('reply.placeholder')}
          send={say('reply.send')}
          sending={say('compose.sending')}
          busy={open.busy}
          replyTo={post.id}
          onSend={(work) =>
            open.change(work, {
              done: say('replied'),
              failed: say('reply.failed'),
            })
          }
          onDone={() => setRound((n) => n + 1)}
        />
      </section>
      {!!replies.length && (
        <section aria-label={say('thread.replies')}>
          <ul>
            {replies.map((reply) => (
              <li key={reply.id} className="border-b border-n-line">
                <PostRow post={reply} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

/** The posts, once open. */
function Gate({ children }: { children: React.ReactNode }) {
  return (
    <NewSpaceGate
      route={monologueRoute}
      name={say('section')}
      opening={say('opening')}
      current="/monologue"
    >
      {children}
    </NewSpaceGate>
  )
}
