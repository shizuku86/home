import { useEffect, useRef, useState } from 'react'

/** Cards rendered per step; more appear as the end of the list comes into view. */
export const pageSize = 30

/**
 * How many entries are shown: a page at first, the next as the end comes
 * into view (or さらに表示 is pressed), the first again when `resetKey`
 * changes.
 */
export function useProgressiveReveal(
  total: number,
  enabled: boolean,
  resetKey: string,
) {
  const [visible, setVisible] = useState(pageSize)
  const sentinel = useRef<HTMLDivElement>(null)
  // A new filter or sort starts again from the top of the results.
  useEffect(() => setVisible(pageSize), [resetKey])
  const hasMore = enabled && visible < total
  useEffect(() => {
    const target = sentinel.current
    if (!target || !hasMore || typeof IntersectionObserver === 'undefined')
      return
    const observer = new IntersectionObserver(
      (observed) => {
        if (observed.some((item) => item.isIntersecting))
          setVisible((count) => count + pageSize)
      },
      { rootMargin: '600px 0px' },
    )
    observer.observe(target)
    return () => observer.disconnect()
    // Kept while more remain: a fresh observer reports the sentinel as
    // intersecting at once, which would reveal page after page in a burst.
  }, [hasMore])
  return {
    visible,
    hasMore,
    sentinel,
    showMore: () => setVisible((count) => count + pageSize),
  }
}
