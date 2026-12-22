import { ImagePlus, X } from 'lucide-react'

import { PhotoImage } from '#/components/photos/photo-image'
import type { PhotoDraft } from '#/components/photos/use-photo-changes'
import { monologuePhotoUrl } from '#/lib/monologue/monologue-route'
import { photosPerRecord } from '#/lib/photos/photo-rules'
import type { PhotoView } from '#/lib/photos/photo-types'
import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import newMonologueText from '#/text/new-monologue.gen'

const say = textOf(newMonologueText)

/** Columns for a number of photos, as Twitter lays them: 2 by 2 for four. */
const columns = (count: number) =>
  count === 1
    ? 'grid-cols-1'
    : count % 3 === 0 || count === 5
      ? 'grid-cols-3'
      : 'grid-cols-2'

/**
 * A post's photos, as Twitter shows them: one wide, more in a grid with
 * thin gaps, all in one rounded frame.
 */
export function PostPhotoGrid({
  photos,
  label,
}: {
  photos: PhotoView[]
  /** The post as the page names it, for the photos' names. */
  label: string
}) {
  if (!photos.length) return null
  return (
    <ul
      aria-label={say('photos.of', { label })}
      className={cn(
        'mt-3 grid gap-0.5 overflow-hidden rounded-2xl border border-n-line',
        columns(photos.length),
      )}
    >
      {photos.map((photo, index) => (
        <li key={photo.id}>
          <PhotoImage
            alt={say('photos.alt', { label, value: index + 1 })}
            blank="bg-n-surface"
            className={cn(
              'w-full object-cover',
              photos.length === 1 ? 'aspect-[4/3]' : 'aspect-square',
            )}
            open={monologuePhotoUrl}
            url={photo.url}
          />
        </li>
      ))}
    </ul>
  )
}

/**
 * The photos chosen in a form, each with its own button to take it out
 * (in its corner, as Twitter's); nothing while none are chosen.
 */
export function ChosenPhotos({ photos }: { photos: PhotoDraft }) {
  const shown = [
    ...photos.kept.map((photo, index) => ({
      key: photo.id,
      image: (
        <PhotoImage
          alt={say('photos.kept-alt', { value: index + 1 })}
          blank="bg-n-surface"
          className={thumb}
          open={monologuePhotoUrl}
          url={photo.url}
        />
      ),
      remove: () => photos.remove(photo.id),
    })),
    ...photos.added.map((item, index) => ({
      key: item.preview,
      image: (
        <img
          alt={say('photos.added-alt', { value: index + 1 })}
          className={thumb}
          src={item.preview}
        />
      ),
      remove: () => photos.unadd(item),
    })),
  ]
  if (!shown.length) return null
  return (
    <ul
      aria-label={say('photos.chosen')}
      className="mt-3 grid grid-cols-3 gap-2"
    >
      {shown.map((photo, index) => (
        <li key={photo.key} className="relative">
          {photo.image}
          <button
            type="button"
            aria-label={say('photos.remove', { value: index + 1 })}
            onClick={photo.remove}
            className="absolute top-1 right-1 flex size-8 items-center justify-center rounded-full bg-n-ink/75 text-n-bg hover:bg-n-ink focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-50"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </li>
      ))}
    </ul>
  )
}

const thumb =
  'aspect-square w-full rounded-2xl border border-n-line object-cover'

/**
 * Adding photos: an icon, as Twitter's, its name read aloud with how
 * many more fit. Shrunk on this device before they are sent.
 */
export function AddPhotos({ photos }: { photos: PhotoDraft }) {
  const full = photos.room <= 0
  const name = photos.preparing
    ? say('photos.preparing')
    : full
      ? say('photos.full', { max: photosPerRecord })
      : say('photos.add', { room: photos.room })
  return (
    <label
      title={name}
      className="relative -ml-2 flex size-9 cursor-pointer items-center justify-center rounded-full text-n-accent hover:bg-n-surface has-[:disabled]:cursor-default has-[:disabled]:opacity-40 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-n-accent"
    >
      <ImagePlus aria-hidden="true" className="size-5" />
      <input
        aria-label={name}
        accept="image/*"
        className="sr-only"
        disabled={full || photos.preparing}
        multiple
        type="file"
        onChange={(event) => {
          void photos.addFiles(event.target.files)
          event.target.value = ''
        }}
      />
    </label>
  )
}
