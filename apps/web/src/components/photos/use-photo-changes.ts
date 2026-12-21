import { useEffect, useRef, useState } from 'react'
import { errorText } from '#/lib/error-text'

import { photosPerRecord } from '#/lib/photos/photo-rules'
import { shrinkPhoto } from '#/lib/photo'
import type { PhotoView } from '#/lib/photos/photo-types'
import type { PhotoChanges } from './photo-changes'

import { textOf } from '#/lib/text/text'
import photosText from '#/text/photos.gen'

const say = textOf(photosText)
type AddedPhoto = { blob: Blob; preview: string }

/**
 * The photos of a record being edited: those it keeps, those added, and
 * what saving sends. Changes an earlier try already sent are not sent again.
 */
export function usePhotoChanges(saved: PhotoView[]) {
  const [removed, setRemoved] = useState<string[]>([])
  const [added, setAdded] = useState<AddedPhoto[]>([])
  // Changes already applied by an earlier try that did not finish.
  const [gone, setGone] = useState<string[]>([])
  const [sent, setSent] = useState<PhotoView[]>([])
  const [error, setError] = useState('')
  const [preparing, setPreparing] = useState(false)
  const kept = [
    ...saved,
    ...sent.filter((photo) => !saved.some((other) => other.id === photo.id)),
  ].filter((photo) => !removed.includes(photo.id) && !gone.includes(photo.id))
  const room = photosPerRecord - kept.length - added.length
  const previews = useRef<string[]>([])
  useEffect(
    () => () => previews.current.forEach((url) => URL.revokeObjectURL(url)),
    [],
  )

  async function addFiles(files: FileList | null) {
    if (!files?.length) return
    setError('')
    setPreparing(true)
    try {
      const chosen = [...files].slice(0, Math.max(0, room))
      const next: AddedPhoto[] = []
      for (const file of chosen) {
        const blob = await shrinkPhoto(file)
        const preview = URL.createObjectURL(blob)
        previews.current.push(preview)
        next.push({ blob, preview })
      }
      setAdded((current) => [...current, ...next])
      if (files.length > chosen.length)
        setError(say('record-photos.too-many', { photosPerRecord }))
    } catch (cause) {
      setError(errorText(cause, say('use-photo-changes.error-text')))
    } finally {
      setPreparing(false)
    }
  }

  /** What saving sends: each change says when it is done. */
  function changes(): PhotoChanges {
    return {
      added: added.map((item) => ({
        blob: item.blob,
        onSent: (photo) => {
          setAdded((items) => items.filter((other) => other !== item))
          setSent((photos) => [...photos, photo])
        },
      })),
      removed: removed.map((id) => ({
        id,
        onGone: () => {
          setRemoved((ids) => ids.filter((other) => other !== id))
          setGone((ids) => [...ids, id])
        },
      })),
    }
  }

  return {
    kept,
    added,
    room,
    preparing,
    error,
    addFiles,
    remove: (id: string) => setRemoved((ids) => [...ids, id]),
    unadd: (item: AddedPhoto) =>
      setAdded((items) => items.filter((other) => other !== item)),
    changes,
  }
}

export type PhotoDraft = ReturnType<typeof usePhotoChanges>
