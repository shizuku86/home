import { useEffect, useRef, useState } from 'react'

/**
 * The width an SVG is shown at, followed as it changes; `initial` until
 * it is first measured.
 */
export function useShownWidth(initial: number) {
  const box = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(initial)
  useEffect(() => {
    const svg = box.current
    if (!svg) return
    const observer = new ResizeObserver(([entry]) => {
      const measured = Math.round(entry.contentRect.width)
      if (measured > 0) setWidth(measured)
    })
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])
  return [box, width] as const
}
