import { useEffect, useState } from 'react'

import type { OpenPhoto } from './photo-changes'

import { textOf } from '#/lib/text/text'
import photosText from '#/text/photos.gen'

const say = textOf(photosText)
/**
 * A photo: an encrypted one is read and opened in this tab first (a blank
 * square of the same size meanwhile, so nothing moves).
 */
export function PhotoImage({
  url,
  alt,
  className,
  open,
  blank = 'bg-muted',
}: {
  url: string
  open: OpenPhoto
  alt: string
  className: string
  /** The look of the square shown until the photo opens. */
  blank?: string
}) {
  const sealed = url.startsWith('sealed-photo:')
  const [opened, setOpened] = useState<{ url: string; src: string }>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!sealed) return
    let current = true
    setFailed(false)
    open(url)
      .then((src) => {
        if (current) setOpened({ url, src })
      })
      .catch(() => {
        if (current) setFailed(true)
      })
    return () => {
      current = false
    }
  }, [sealed, url, open])
  const src = sealed ? (opened?.url === url ? opened.src : undefined) : url
  if (!src)
    return (
      <span
        role="img"
        aria-label={failed ? say('photo-image.aria-label', { alt }) : alt}
        className={`${className} block ${blank}`}
      />
    )
  return <img alt={alt} className={className} loading="lazy" src={src} />
}
