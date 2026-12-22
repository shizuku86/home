import { createContext, useContext } from 'react'

import type { useMonologue } from '#/components/monologue/use-monologue'
import type { PostThreads } from '#/lib/monologue/post-thread'

/** Who the posts are shown as written by: the profile's account. */
export interface PostWriter {
  name: string
  icon: string | null | undefined
  /** Undefined while the accounts are read. */
  handle: string | undefined
}

export type OpenMonologue = Omit<ReturnType<typeof useMonologue>, 'posts'> & {
  threads: PostThreads
  writer: PostWriter
}

/** The posts open on the page, for its rows and their windows. */
export const MonologueContext = createContext<OpenMonologue | undefined>(
  undefined,
)

export function useOpenMonologue() {
  const open = useContext(MonologueContext)
  if (!open) throw new Error('useOpenMonologue is used outside its page')
  return open
}
