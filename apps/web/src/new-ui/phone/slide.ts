/** A phone (narrower than Tailwind's `sm`): the left column is not shown. */
export const isPhone = () => window.matchMedia('(max-width: 39.999rem)').matches

/**
 * Makes a change of page as one slide (new-ui.css): the screen stands
 * still until the change is done, so pages passed on the way are not seen.
 * At once where the browser cannot, less motion is wanted, or a window is
 * open over the page.
 */
export async function slide(
  way: 'up' | 'down' | undefined,
  change: () => Promise<void>,
) {
  const root = document.documentElement
  if (
    !('startViewTransition' in document) ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.querySelector('dialog[open]')
  )
    return change()
  root.dataset.nSlide = way ?? 'none'
  const shown = document.startViewTransition(change)
  // Another began, or the tab was left: the page has changed all the same.
  shown.ready.catch(() => undefined)
  const done = () => {
    if (current === shown) delete root.dataset.nSlide
  }
  current = shown
  shown.finished.then(done, done)
  await shown.updateCallbackDone
}

let current: ViewTransition | undefined
