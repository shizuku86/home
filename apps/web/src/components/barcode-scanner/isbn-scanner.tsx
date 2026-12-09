import { useRef, useState } from 'react'
import { Check } from 'lucide-react'

import { looksLikePriceCode } from '../../../../shared/price-code'
import { Button } from '#/components/ui/button'
import { BarcodeScannerDialog } from './barcode-scanner-dialog'
import type { ReadBarcode } from './use-barcode-camera'

export interface ScannedBookCodes {
  isbn: string
  priceCode?: string
}

function hasValidEan13CheckDigit(value: string) {
  if (!/^\d{13}$/.test(value)) return false
  const sum = value
    .slice(0, 12)
    .split('')
    .reduce(
      (total, digit, index) =>
        total + Number(digit) * (index % 2 === 0 ? 1 : 3),
      0,
    )
  return (10 - (sum % 10)) % 10 === Number(value[12])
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
    if (completedRef.current || !hasValidEan13CheckDigit(code)) return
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
      description="ISBNと、その下にある価格コードを順番に読み取ります。"
      title="書籍バーコードを読み取る"
      onClose={onClose}
      onRead={read}
    >
      <div className="grid grid-cols-2 gap-2 text-sm">
        <p className={isbn ? 'text-green-700' : 'text-muted-foreground'}>
          {isbn && <Check className="mr-1 inline size-4" />}
          ISBN：{isbn ?? '未読取'}
        </p>
        <p className={priceCode ? 'text-green-700' : 'text-muted-foreground'}>
          {priceCode && <Check className="mr-1 inline size-4" />}
          価格コード：{priceCode ?? '未読取'}
        </p>
      </div>
      {/* Kept in place while hidden, so nothing moves under the finger. */}
      <Button
        className={isbn && !priceCode ? 'w-full' : 'invisible w-full'}
        disabled={!isbn || !!priceCode}
        variant="outline"
        onClick={finishWithoutPriceCode}
      >
        価格コードなしで進む
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        価格コードがない本は、ISBNを読み取った後に上のボタンで進めます。
      </p>
    </BarcodeScannerDialog>
  )
}
