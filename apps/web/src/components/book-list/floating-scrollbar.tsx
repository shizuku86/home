import { useEffect, useRef, useState } from 'react'
import { cn } from '#/lib/utils'

/**
 * A copy of the frame's horizontal scrollbar pinned to the bottom of the
 * screen. The frame's own scrollbar is at its bottom edge, which stays below
 * the screen until the page is scrolled down to the end of the table; this
 * one is shown while that edge is out of sight, and both scroll together.
 */
export function FloatingScrollbar({
  frame,
}: {
  frame: React.RefObject<HTMLDivElement | null>
}) {
  const bar = useRef<HTMLDivElement>(null)
  const edge = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [overflowing, setOverflowing] = useState(false)
  const [edgeVisible, setEdgeVisible] = useState(true)

  useEffect(() => {
    const target = frame.current
    if (!target) return
    const measure = () => {
      setWidth(target.scrollWidth)
      setOverflowing(target.scrollWidth > target.clientWidth + 1)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(target)
    if (target.firstElementChild) observer.observe(target.firstElementChild)
    return () => observer.disconnect()
  }, [frame])

  useEffect(() => {
    const target = edge.current
    if (!target || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) =>
      setEdgeVisible(entry.isIntersecting),
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const target = frame.current
    const copy = bar.current
    if (!target || !copy) return
    // Setting the same scrollLeft fires no event, so this cannot loop.
    const fromFrame = () => {
      if (copy.scrollLeft !== target.scrollLeft)
        copy.scrollLeft = target.scrollLeft
    }
    const fromBar = () => {
      if (target.scrollLeft !== copy.scrollLeft)
        target.scrollLeft = copy.scrollLeft
    }
    fromFrame()
    target.addEventListener('scroll', fromFrame, { passive: true })
    copy.addEventListener('scroll', fromBar, { passive: true })
    return () => {
      target.removeEventListener('scroll', fromFrame)
      copy.removeEventListener('scroll', fromBar)
    }
  }, [frame, overflowing, edgeVisible])

  const shown = overflowing && !edgeVisible
  return (
    <>
      {/* Marks the frame's bottom edge, where its own scrollbar is. */}
      <div aria-hidden="true" className="h-px" ref={edge} />
      <div
        aria-hidden="true"
        className={cn(
          // Phones swipe the table itself, so the copy is for wider screens.
          'sticky bottom-0 z-20 hidden overflow-x-auto overflow-y-hidden rounded-b-xl border bg-background/95 backdrop-blur sm:block',
          !shown && 'invisible h-0 border-0',
        )}
        data-testid="book-table-scrollbar"
        ref={bar}
      >
        <div style={{ width, height: 1 }} />
      </div>
    </>
  )
}
