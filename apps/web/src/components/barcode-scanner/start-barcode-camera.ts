/** zxing's `ResultMetadataType.UPC_EAN_EXTENSION`: the add-on it read. */
const addOnMetadata = 7

/** One barcode the camera read: its digits, and a 5-digit add-on if any. */
export interface ReadBarcode {
  code: string
  addOn: string | null
}

/**
 * Starts reading barcodes with the back camera into `video`. Returns the
 * way to stop it, which also works while the camera is still starting:
 * then it stops as soon as it has started, and nothing it reads meanwhile
 * is passed on. `onFailed` is called if the camera cannot start.
 */
export function startBarcodeCamera(
  video: HTMLVideoElement,
  onRead: (read: ReadBarcode) => void,
  onFailed: () => void,
): () => void {
  let stopped = false
  const closed = () => stopped
  let stop: (() => void) | undefined
  void (async () => {
    try {
      const { BrowserMultiFormatReader } = await import('@zxing/browser')
      if (closed()) return
      const controls =
        await new BrowserMultiFormatReader().decodeFromConstraints(
          { audio: false, video: { facingMode: { ideal: 'environment' } } },
          video,
          (result) => {
            if (closed() || !result) return
            const addOn = result.getResultMetadata().get(addOnMetadata)
            onRead({
              code: result.getText().replace(/\D/g, ''),
              addOn:
                typeof addOn === 'string' && /^\d{5}$/.test(addOn)
                  ? addOn
                  : null,
            })
          },
        )
      if (closed()) controls.stop()
      else stop = () => controls.stop()
    } catch {
      if (!closed()) onFailed()
    }
  })()
  return () => {
    stopped = true
    stop?.()
  }
}
