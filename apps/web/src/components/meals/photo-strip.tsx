import type { FoodPhoto } from './food-record'
import { PhotoImage } from './photo-image'

/** A record's photos, small, in a row that scrolls sideways when long. */
export function PhotoStrip({
  photos,
  label,
}: {
  photos: FoodPhoto[]
  label: string
}) {
  return (
    <ul
      aria-label={`${label}の写真`}
      className="-mx-1 mb-3 flex gap-2 overflow-x-auto px-1"
    >
      {photos.map((photo, index) => (
        <li className="shrink-0" key={photo.id}>
          <PhotoImage
            alt={`${label}の写真${index + 1}`}
            className="size-24 rounded-lg border object-cover"
            url={photo.url}
          />
        </li>
      ))}
    </ul>
  )
}
