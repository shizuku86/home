import { useEffect, useRef } from 'react'

/** A phone (narrower than Tailwind's `sm`): the left column is not shown. */
const phone = '(max-width: 39.999rem)'

/** What a swipe across must not be taken from: it moves there itself. */
const ownMoves = 'input, textarea, select, [contenteditable], [data-no-swipe]'

/** Whether `element` or one above it scrolls sideways. */
function scrollsAcross(element: Element | null) {
  for (let at = element; at && at !== document.body; at = at.parentElement) {
    const { overflowX } = getComputedStyle(at)
    if (
      (overflowX === 'auto' || overflowX === 'scroll') &&
      at.scrollWidth > at.clientWidth
    )
      return true
  }
  return false
}

/**
 * On a phone, a swipe to the right begun on the left part of the page
 * (as on Twitter) calls `onOpen`, to slide the menu in. Not when it
 * begins on something that moves across itself (a row of photos, a
 * field), nor while a window is open.
 */
export function useMenuSwipe(onOpen: () => void) {
  const open = useRef(onOpen)
  open.current = onOpen
  useEffect(() => {
    let start: { x: number; y: number } | undefined
    const begin = (event: TouchEvent) => {
      start = undefined
      if (event.touches.length !== 1) return
      if (!window.matchMedia(phone).matches) return
      if (document.querySelector('dialog[open]')) return
      const [touch] = event.touches
      // The left part of the page, past the very edge the browser may
      // take for going back.
      if (touch.clientX > window.innerWidth * 0.4) return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest(ownMoves) || scrollsAcross(target)) return
      start = { x: touch.clientX, y: touch.clientY }
    }
    const end = (event: TouchEvent) => {
      if (!start) return
      const [touch] = event.changedTouches
      const dx = touch.clientX - start.x
      const dy = touch.clientY - start.y
      start = undefined
      // Across to the right, far enough and more across than down.
      if (dx > 70 && Math.abs(dy) < dx / 2) open.current()
    }
    const cancel = () => {
      start = undefined
    }
    document.addEventListener('touchstart', begin, { passive: true })
    document.addEventListener('touchend', end, { passive: true })
    document.addEventListener('touchcancel', cancel, { passive: true })
    return () => {
      document.removeEventListener('touchstart', begin)
      document.removeEventListener('touchend', end)
      document.removeEventListener('touchcancel', cancel)
    }
  }, [])
}
