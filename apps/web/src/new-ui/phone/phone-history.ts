import type { AnyRouter } from '@tanstack/react-router'

import { inNewUi } from '../new-ui-paths'
import { moveTo, slideOf, upFrom } from './levels'
import { noteSeen, seenUpTo } from './seen-pages'
import { isPhone, slide } from './slide'

const indexOf = (router: AnyRouter) => router.history.location.state.__TSR_index

/** Until the page is drawn; never long, as the screen stands still for it. */
const drawn = (router: AnyRouter) =>
  new Promise<void>((resolve) => {
    const finish = () => {
      stop()
      clearTimeout(timer)
      resolve()
    }
    const stop = router.subscribe('onRendered', finish)
    const timer = setTimeout(finish, 400)
  })

/** Goes back so many entries; false when the browser did not. */
function goBack(router: AnyRouter, by: number) {
  const target = indexOf(router) - by
  return new Promise<boolean>((resolve) => {
    const finish = () => {
      stop()
      clearTimeout(timer)
      resolve(indexOf(router) === target)
    }
    const stop = router.history.subscribe(() => {
      if (indexOf(router) === target) finish()
    })
    const timer = setTimeout(finish, 1000)
    router.history.go(-by)
  })
}

/** What the page before is, and so where ← and a swipe go up to. */
export function upNow(router: AnyRouter) {
  const index = indexOf(router)
  const before = index > 0 ? seenUpTo(index)[index - 1] : undefined
  const to = upFrom(before, router.history.location.pathname)
  return to === undefined ? undefined : { to, before: to === before }
}

/** On a phone, one level up; false at the home, above which is the menu. */
export function goUp(router: AnyRouter): boolean {
  const up = upNow(router)
  if (!up) return false
  void slide('up', async () => {
    const shown = drawn(router)
    if (up.before) await goBack(router, 1)
    else await router.navigate({ to: up.to, replace: true })
    await shown
  })
  return true
}

/**
 * Notes the pages seen, and on a phone makes every page opened keep the
 * history as the levels (levels.ts). A change of the page's own address
 * (a filter, a replaced entry) is as it was, and so is all of it on wider
 * screens, where the left column is always there.
 */
export function keepLevels(router: AnyRouter) {
  const note = () => noteSeen(indexOf(router), router.history.location.pathname)
  note()
  router.history.subscribe(note)

  const navigate = router.navigate
  const open: typeof navigate = async (options) => {
    const { replace, reloadDocument, href } = options as {
      replace?: boolean
      reloadDocument?: boolean
      href?: string
    }
    const from = router.history.location.pathname
    if (replace || reloadDocument || href || !isPhone() || !inNewUi(from))
      return navigate(options)
    const next = router.buildLocation(options as never)
    const to = next.pathname
    if (to === from || !inNewUi(to)) return navigate(options)
    const move = moveTo(seenUpTo(indexOf(router)), to)
    await slide(slideOf(from, to), async () => {
      const shown = drawn(router)
      if (move.back && !(await goBack(router, move.back))) return
      // As it was left there, unless something of it is asked for.
      if (!(move.there && !next.searchStr && !next.hash)) {
        let first = move.replace
        for (const page of move.through) {
          router.history[first ? 'replace' : 'push'](page)
          // Written now, or the next would take its place.
          router.history.flush()
          first = false
        }
        await navigate({
          ...options,
          // The way was worked out from the page it was asked on.
          from: undefined,
          to,
          params: undefined,
          search: next.search,
          hash: next.hash,
          replace: first,
        } as never)
      }
      await shown
    })
  }
  router.navigate = open
}
