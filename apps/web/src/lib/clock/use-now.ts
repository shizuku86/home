import { useEffect, useState } from 'react'

/**
 * The time now, read again on each turn of the second (`second`, so a
 * clock never skips one) or on each frame (`frame`, for hundredths), or
 * not at all (`still`).
 */
export function useNow(pace: 'second' | 'frame' | 'still') {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    setNow(Date.now())
    if (pace === 'still') return
    if (pace === 'frame') {
      let frame = requestAnimationFrame(function tick() {
        setNow(Date.now())
        frame = requestAnimationFrame(tick)
      })
      return () => cancelAnimationFrame(frame)
    }
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      const at = Date.now()
      setNow(at)
      timer = setTimeout(tick, 1000 - (at % 1000) + 5)
    }
    timer = setTimeout(tick, 1000 - (Date.now() % 1000) + 5)
    return () => clearTimeout(timer)
  }, [pace])
  return now
}
