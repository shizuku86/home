import { useEffect, useRef } from 'react'

import { iosBridge } from '#/lib/app-bridge'
import { isPhone } from './slide'

/** What a swipe across must not be taken from: it moves there itself. */
const ownMoves = 'input, textarea, select, [contenteditable], [data-no-swipe]'

/** The edge from which iOS itself goes back, in Safari; not in the app. */
const browsersEdge = 24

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
 * On a phone, a swipe to the right begun on the left part of the page calls
 * `onSwipe`, to go one level up (the menu, at the home). Not when it begins
 * on something that moves across itself (a row of photos, a field), nor
 * while a window is open.
 */
export function usePhoneSwipe(onSwipe: () => void) {
  const swiped = useRef(onSwipe)
  swiped.current = onSwipe
  useEffect(() => {
    let start: { x: number; y: number } | undefined
    const begin = (event: TouchEvent) => {
      start = undefined
      if (event.touches.length !== 1) return
      if (!isPhone()) return
      if (document.querySelector('dialog[open]')) return
      const [touch] = event.touches
      if (touch.clientX > window.innerWidth * 0.4) return
      // The browser's own way back, which goes to the same page.
      if (touch.clientX < browsersEdge && !iosBridge()) return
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
      if (dx > 70 && Math.abs(dy) < dx / 2) swiped.current()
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
