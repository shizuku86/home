import { ImagePlus } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { photosPerRecord } from '#/lib/photos/photo-rules'
import { PhotoImage } from './photo-image'
import type { OpenPhoto } from './photo-changes'
import type { PhotoDraft } from './use-photo-changes'

/** The photos part of a record's form: kept, added, and adding more. */
export function PhotoFields({
  photos,
  busy,
  open,
  saveLabel = '保存',
}: {
  photos: PhotoDraft
  busy: boolean
  open: OpenPhoto
  /** The button that sends the changes. */
  saveLabel?: string
}) {
  return (
    <fieldset className="mt-5" disabled={busy}>
      <legend className="mb-1.5 text-sm font-medium">
        写真（{photosPerRecord}枚まで）
      </legend>
      <ul className="flex flex-wrap gap-3">
        {photos.kept.map((photo, index) => (
          <li className="w-28" key={photo.id}>
            <PhotoImage
              alt={`保存済みの写真${index + 1}`}
              className="aspect-square w-full rounded-lg border object-cover"
              open={open}
              url={photo.url}
            />
            <Button
              className="mt-1 w-full"
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => photos.remove(photo.id)}
            >
              この写真を外す
            </Button>
          </li>
        ))}
        {photos.added.map((item, index) => (
          <li className="w-28" key={item.preview}>
            <img
              alt={`追加する写真${index + 1}`}
              className="aspect-square w-full rounded-lg border object-cover"
              src={item.preview}
            />
            <Button
              className="mt-1 w-full"
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => photos.unadd(item)}
            >
              追加をやめる
            </Button>
          </li>
        ))}
      </ul>
      <label
        className={`mt-3 inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium hover:bg-accent has-[:disabled]:cursor-default has-[:disabled]:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring`}
      >
        <ImagePlus className="size-4" />
        {photos.preparing ? '写真を準備中…' : '写真を追加'}
        <input
          accept="image/*"
          className="sr-only"
          disabled={photos.room <= 0 || photos.preparing}
          multiple
          type="file"
          onChange={(event) => {
            void photos.addFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </label>
      <p className="mt-1.5 text-xs text-muted-foreground">
        写真は自動で小さくしてから送ります。追加・外した写真は「{saveLabel}
        」で反映されます。
      </p>
      {photos.error && (
        <p className="mt-1.5 text-sm text-destructive" role="alert">
          {photos.error}
        </p>
      )}
    </fieldset>
  )
}
