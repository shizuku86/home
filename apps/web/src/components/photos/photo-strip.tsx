import type { PhotoView } from '#/lib/photos/photo-types'
import type { OpenPhoto } from './photo-changes'
import { PhotoImage } from './photo-image'

import { textOf } from '#/lib/text/text'
import photosText from '#/text/photos.gen'

const say = textOf(photosText)
/** A record's photos, small, in a row that scrolls sideways when long. */
export function PhotoStrip({
  photos,
  label,
  open,
}: {
  photos: PhotoView[]
  label: string
  open: OpenPhoto
}) {
  return (
    <ul
      aria-label={say('photo-strip.aria-label', { label })}
      className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1"
    >
      {photos.map((photo, index) => (
        <li className="shrink-0" key={photo.id}>
          <PhotoImage
            alt={say('photo-strip.alt', { label, value: index + 1 })}
            className="size-24 rounded-lg border object-cover"
            open={open}
            url={photo.url}
          />
        </li>
      ))}
    </ul>
  )
}
