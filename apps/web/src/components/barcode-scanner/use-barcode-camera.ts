import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

import { startBarcodeCamera } from './start-barcode-camera'
import type { ReadBarcode } from './start-barcode-camera'

export type { ReadBarcode } from './start-barcode-camera'

/**
 * Reads barcodes with the back camera into `video` while mounted, and stops
 * the camera when unmounted. The camera starts once: a new `onRead` from
 * the page is used without restarting it. Returns what to say when the
 * camera could not start.
 */
export function useBarcodeCamera(
  video: RefObject<HTMLVideoElement | null>,
  onRead: (read: ReadBarcode) => void,
) {
  const [error, setError] = useState<string>()
  const read = useRef(onRead)
  read.current = onRead

  useEffect(() => {
    if (!video.current) return
    return startBarcodeCamera(
      video.current,
      (barcode) => read.current(barcode),
      () =>
        setError(
          'カメラを開始できませんでした。カメラの許可を確認するか、コードを手入力してください。',
        ),
    )
  }, [video])

  return error
}
