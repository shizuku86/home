import { useRef, useState } from 'react'
import { Check } from 'lucide-react'

import { hasEan13CheckDigit } from '../../../../shared/ean13'
import { looksLikePriceCode } from '../../../../shared/price-code'
import { Button } from '#/components/ui/button'
import { BarcodeScannerDialog } from './barcode-scanner-dialog'
import type { ReadBarcode } from './use-barcode-camera'

import { textOf } from '#/lib/text/text'
import barcodeScannerText from '#/text/barcode-scanner.gen'

const say = textOf(barcodeScannerText)
export interface ScannedBookCodes {
  isbn: string
  priceCode?: string
}

/** Reads a book's ISBN and then its price code (the second barcode). */
export function IsbnScanner({
  onClose,
  onDetected,
}: {
  onClose: () => void
  onDetected: (codes: ScannedBookCodes) => void
}) {
  const isbnRef = useRef<string | undefined>(undefined)
  const priceCodeRef = useRef<string | undefined>(undefined)
  const completedRef = useRef(false)
  const [isbn, setIsbn] = useState<string>()
  const [priceCode, setPriceCode] = useState<string>()

  function read({ code }: ReadBarcode) {
    if (completedRef.current || !hasEan13CheckDigit(code)) return
    if (/^(978|979)/.test(code)) {
      isbnRef.current = code
      setIsbn(code)
    } else if (looksLikePriceCode(code)) {
      priceCodeRef.current = code
      setPriceCode(code)
    } else return
    if (isbnRef.current && priceCodeRef.current) {
      completedRef.current = true
      onDetected({ isbn: isbnRef.current, priceCode: priceCodeRef.current })
    }
  }

  function finishWithoutPriceCode() {
    if (!isbnRef.current || completedRef.current) return
    completedRef.current = true
    onDetected({ isbn: isbnRef.current })
  }

  return (
    <BarcodeScannerDialog
      description={say('isbn-scanner.description')}
      title={say('isbn-scanner.title')}
      onClose={onClose}
      onRead={read}
    >
      <div className="grid grid-cols-2 gap-2 text-sm">
        <p className={isbn ? 'text-green-700' : 'text-muted-foreground'}>
          {isbn && <Check className="mr-1 inline size-4" />}
          {say('isbn-scanner.p', { value: isbn ?? say('isbn-scanner.p-2') })}
        </p>
        <p className={priceCode ? 'text-green-700' : 'text-muted-foreground'}>
          {priceCode && <Check className="mr-1 inline size-4" />}
          {say('isbn-scanner.p-3', {
            value: priceCode ?? say('isbn-scanner.p-2'),
          })}
        </p>
      </div>
      {/* Kept in place while hidden, so nothing moves under the finger. */}
      <Button
        className={isbn && !priceCode ? 'w-full' : 'invisible w-full'}
        disabled={!isbn || !!priceCode}
        variant="outline"
        onClick={finishWithoutPriceCode}
      >
        {say('isbn-scanner.button')}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {say('isbn-scanner.p-4')}
      </p>
    </BarcodeScannerDialog>
  )
}
