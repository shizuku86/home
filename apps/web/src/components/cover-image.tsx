import { useRef } from 'react'
import { BookOpen, X } from 'lucide-react'

import { useCoverSource } from '#/components/book-cover'
import { Button } from '#/components/ui/button'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
interface CoverImageProps {
  /** Images to try, best first; the first that loads is shown. */
  sources: string[]
  alt: string
  className?: string
}

/** A cover that opens full size when tapped; Esc or a tap outside closes it. */
export function CoverImage({ sources, alt, className }: CoverImageProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const { src, onError, onLoad } = useCoverSource(sources)
  if (!src)
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        <BookOpen aria-hidden="true" className="size-10" />
      </div>
    )

  return (
    <>
      <button
        type="button"
        aria-label={say('cover-image.aria-label', { alt })}
        className="block h-full w-full cursor-zoom-in"
        onClick={() => dialogRef.current?.showModal()}
      >
        <img
          key={src}
          className={className}
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={onError}
          onLoad={onLoad}
        />
      </button>
      <dialog
        ref={dialogRef}
        aria-label={alt}
        className="m-auto max-h-[90dvh] max-w-[92vw] overflow-visible bg-transparent p-0 backdrop:bg-black/80"
        onClick={(event) => {
          // Clicks on the backdrop target the dialog itself.
          if (event.target === event.currentTarget) event.currentTarget.close()
        }}
      >
        <img
          className="max-h-[90dvh] max-w-[92vw] rounded-md object-contain"
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
        />
        <Button
          aria-label={say('account-menu.aria-label-2')}
          className="absolute -top-3 -right-3 rounded-full"
          size="icon"
          type="button"
          variant="outline"
          onClick={() => dialogRef.current?.close()}
        >
          <X />
        </Button>
      </dialog>
    </>
  )
}
