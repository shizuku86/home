import { useEffect, useState } from 'react'

import { foodPhotoUrl } from '#/lib/food'

/**
 * A photo: an encrypted one is read and opened in this tab first (a blank
 * square of the same size meanwhile, so nothing moves).
 */
export function PhotoImage({
  url,
  alt,
  className,
}: {
  url: string
  alt: string
  className: string
}) {
  const sealed = url.startsWith('sealed-photo:')
  const [opened, setOpened] = useState<{ url: string; src: string }>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!sealed) return
    let current = true
    setFailed(false)
    foodPhotoUrl(url)
      .then((src) => {
        if (current) setOpened({ url, src })
      })
      .catch(() => {
        if (current) setFailed(true)
      })
    return () => {
      current = false
    }
  }, [sealed, url])
  const src = sealed ? (opened?.url === url ? opened.src : undefined) : url
  if (!src)
    return (
      <span
        role="img"
        aria-label={failed ? `${alt}（表示できませんでした）` : alt}
        className={`${className} block bg-muted`}
      />
    )
  return <img alt={alt} className={className} loading="lazy" src={src} />
}
