import { useRef, useState } from 'react'

import { parseMagazineCode } from '../../../../shared/magazine-code'
import { BarcodeScannerDialog } from './barcode-scanner-dialog'
import type { ReadBarcode } from './use-barcode-camera'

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
      description="裏表紙の「491」から始まるバーコードを、右側の短いバーコードまで入れて写してください。"
      title="雑誌のバーコードを読み取る"
      onClose={onClose}
      onRead={read}
    >
      <p className="text-center text-xs text-muted-foreground" role="status">
        {notMagazine
          ? '本のバーコードです。本は「本」のページで登録してください。'
          : '価格が読み取れなかったときは、あとで入力できます。'}
      </p>
    </BarcodeScannerDialog>
  )
}
