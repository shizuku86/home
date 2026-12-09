import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

/** zxing's `ResultMetadataType.UPC_EAN_EXTENSION`: the add-on it read. */
const addOnMetadata = 7

/** One barcode the camera read: its digits, and a 5-digit add-on if any. */
export interface ReadBarcode {
  code: string
  addOn: string | null
}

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
    let stop: (() => void) | undefined
    // Set by the cleanup below, read after each await.
    let stopped = false
    const closed = () => stopped
    void (async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser')
        if (closed() || !video.current) return
        const reader = new BrowserMultiFormatReader()
        const controls = await reader.decodeFromConstraints(
          { audio: false, video: { facingMode: { ideal: 'environment' } } },
          video.current,
          (result) => {
            if (!result) return
            const addOn = result.getResultMetadata().get(addOnMetadata)
            read.current({
              code: result.getText().replace(/\D/g, ''),
              addOn:
                typeof addOn === 'string' && /^\d{5}$/.test(addOn)
                  ? addOn
                  : null,
            })
          },
        )
        // Closed while the camera was starting: it stops at once.
        if (closed()) controls.stop()
        else stop = () => controls.stop()
      } catch {
        if (!closed())
          setError(
            'カメラを開始できませんでした。カメラの許可を確認するか、コードを手入力してください。',
          )
      }
    })()
    return () => {
      stopped = true
      stop?.()
    }
  }, [video])

  return error
}
