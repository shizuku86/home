import type { Post, PostMark } from './monologue-types'

// How the ひとりごと posts hang together as threads of one's own, as
// Twitter's: a post answers another (`replyTo`), and an answer to a post
// deleted since stands alone, marked as such.

/** The posts as threads, from the list (the newest first) as read. */
export function postThreads(posts: Post[]) {
  const byId = new Map(posts.map((post) => [post.id, post]))
  const replies = new Map<string, Post[]>()
  for (const post of posts) {
    if (post.replyTo === undefined || !byId.has(post.replyTo)) continue
    const list = replies.get(post.replyTo) ?? []
    list.push(post)
    replies.set(post.replyTo, list)
  }
  // The list is the newest first; answers read the oldest first.
  for (const list of replies.values()) list.reverse()

  /** Whether a post answers one deleted since. */
  const answersGone = (post: Post) =>
    post.replyTo !== undefined && !byId.has(post.replyTo)

  return {
    /** The post of an id, if it is still there. */
    get: (id: string) => byId.get(id),
    /**
     * What the profile lists, the newest first: posts of their own, and
     * answers to posts deleted since.
     */
    roots: posts.filter(
      (post) => post.replyTo === undefined || answersGone(post),
    ),
    /** The answers to a post, the oldest first. */
    repliesOf: (id: string) => replies.get(id) ?? [],
    /** The posts a post answers, up to the first: the oldest first. */
    ancestorsOf(id: string) {
      const chain: Post[] = []
      const seen = new Set([id])
      let parent = byId.get(id)?.replyTo
      while (parent !== undefined && !seen.has(parent)) {
        const post = byId.get(parent)
        if (!post) break
        seen.add(parent)
        chain.unshift(post)
        parent = post.replyTo
      }
      return chain
    },
    answersGone,
    /** The posts with a mark, the last marked first. */
    marked: (mark: PostMark) =>
      posts
        .filter((post) => post.marks[mark] !== undefined)
        .sort((x, y) => (x.marks[mark]! < y.marks[mark]! ? 1 : -1)),
  }
}

export type PostThreads = ReturnType<typeof postThreads>
