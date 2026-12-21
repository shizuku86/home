import { useRef, useState } from 'react'

import { parseMagazineCode } from '../../../../shared/magazine-code'
import { BarcodeScannerDialog } from './barcode-scanner-dialog'
import type { ReadBarcode } from './use-barcode-camera'

import { textOf } from '#/lib/text/text'
import barcodeScannerText from '#/text/barcode-scanner.gen'

const say = textOf(barcodeScannerText)
/**
 * Reads a magazine's barcode with the camera. The add-on (the price) comes
 * with it when the camera catches it too; the price can be typed otherwise.
 */
export function MagazineScanner({
  onClose,
  onDetected,
}: {
  onClose: () => void
  onDetected: (code: string, addOn: string | null) => void
}) {
  const completedRef = useRef(false)
  const [notMagazine, setNotMagazine] = useState(false)

  function read({ code, addOn }: ReadBarcode) {
    if (completedRef.current) return
    if (!parseMagazineCode(code)) {
      // An ISBN or a price code: this is a book.
      if (/^(97[89]|19[12])/.test(code)) setNotMagazine(true)
      return
    }
    completedRef.current = true
    onDetected(code, addOn)
  }

  return (
    <BarcodeScannerDialog
      description={say('magazine-scanner.description')}
      title={say('magazine-scanner.title')}
      onClose={onClose}
      onRead={read}
    >
      <p className="text-center text-xs text-muted-foreground" role="status">
        {notMagazine ? say('magazine-scanner.p') : say('magazine-scanner.p-2')}
      </p>
    </BarcodeScannerDialog>
  )
}
