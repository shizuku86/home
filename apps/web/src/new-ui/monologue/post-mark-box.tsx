import { Bookmark, Heart } from 'lucide-react'
import { useRef, useState } from 'react'

import type { Post, PostMark } from '#/lib/monologue/monologue-types'
import { cn } from '#/lib/utils'
import { useOpenMonologue } from './monologue-context'

import { textOf } from '#/lib/text/text'
import newMonologueText from '#/text/new-monologue.gen'

const say = textOf(newMonologueText)

const looks = {
  liked: {
    icon: Heart,
    hover: 'hover:bg-n-like/10 hover:text-n-like',
    on: 'text-n-like',
  },
  bookmarked: {
    icon: Bookmark,
    hover: 'hover:bg-n-accent/10 hover:text-n-accent',
    on: 'text-n-accent',
  },
} as const

/** How long a second press is not taken (a double click's second). */
const REST_MS = 400

/**
 * A mark on a post (いいね, ブックマーク), as Twitter's icon, filled while
 * it is on: a checkbox, since it is a value of the post. It shows what was
 * chosen at once and goes back if it could not be saved; a double press
 * counts as one, so it does not take off what it has just put on.
 */
export function PostMarkBox({
  post,
  mark,
  when,
}: {
  post: Post
  mark: PostMark
  when: string
}) {
  const { change } = useOpenMonologue()
  const [saving, setSaving] = useState<boolean>()
  const pressed = useRef(-Infinity)
  const on = saving ?? post.marks[mark] !== undefined
  const { icon: Icon, hover, on: onLook } = looks[mark]
  return (
    <label
      title={say(mark)}
      className={cn(
        'relative inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-n-muted has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-n-accent',
        hover,
        on && onLook,
      )}
    >
      <input
        type="checkbox"
        aria-label={say(`${mark}.label`, { when })}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
        checked={on}
        onChange={(event) => {
          const now = performance.now()
          if (saving !== undefined || now - pressed.current < REST_MS) return
          pressed.current = now
          const next = event.target.checked
          setSaving(next)
          void change((monologue) => monologue.mark(post.id, mark, next), {
            failed: say('mark-failed'),
          }).then(() => setSaving(undefined))
        }}
      />
      <Icon
        aria-hidden="true"
        className={cn('size-[18px]', on && 'fill-current')}
      />
    </label>
  )
}
