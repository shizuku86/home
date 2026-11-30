import { useEffect, useRef, useState } from 'react'
import { Camera, Check, X } from 'lucide-react'

import { looksLikePriceCode } from '../../../shared/price-code'

import { Button } from '#/components/ui/button'

export interface ScannedBookCodes {
  isbn: string
  priceCode?: string
}

interface IsbnScannerProps {
  onClose: () => void
  onDetected: (codes: ScannedBookCodes) => void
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

export function IsbnScanner({ onClose, onDetected }: IsbnScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const isbnRef = useRef<string | undefined>(undefined)
  const priceCodeRef = useRef<string | undefined>(undefined)
  const completedRef = useRef(false)
  const [isbn, setIsbn] = useState<string>()
  const [priceCode, setPriceCode] = useState<string>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    let stop: (() => void) | undefined

    void (async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser')
        if (!videoRef.current) return
        const reader = new BrowserMultiFormatReader()
        const controls = await reader.decodeFromConstraints(
          {
            audio: false,
            video: { facingMode: { ideal: 'environment' } },
          },
          videoRef.current,
          (result) => {
            if (!result || completedRef.current) return
            const code = result.getText().replace(/\D/g, '')
            if (!hasValidEan13CheckDigit(code)) return

            if (/^(978|979)/.test(code)) {
              isbnRef.current = code
              setIsbn(code)
            } else if (looksLikePriceCode(code)) {
              priceCodeRef.current = code
              setPriceCode(code)
            } else {
              return
            }

            if (isbnRef.current && priceCodeRef.current) {
              completedRef.current = true
              onDetected({
                isbn: isbnRef.current,
                priceCode: priceCodeRef.current,
              })
            }
          },
        )
        stop = () => controls.stop()
      } catch {
        setError(
          'カメラを開始できませんでした。カメラの許可を確認するか、コードを手入力してください。',
        )
      }
    })()

    return () => {
      stop?.()
    }
  }, [onDetected])

  function finishWithoutPriceCode() {
    if (!isbnRef.current || completedRef.current) return
    completedRef.current = true
    onDetected({ isbn: isbnRef.current })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="書籍バーコードを読み取る"
    >
      <section className="w-full max-w-lg overflow-hidden rounded-2xl bg-background shadow-2xl">
        <header className="flex items-center justify-between p-4">
          <div>
            <h2 className="flex items-center gap-2 font-semibold">
              <Camera className="size-5" /> 書籍バーコードを読み取る
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              ISBNと、その下にある価格コードを順番に読み取ります。
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="閉じる"
          >
            <X />
          </Button>
        </header>

        <div className="relative aspect-[4/3] bg-black">
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            muted
            playsInline
          />
          {!error && (
            <div className="pointer-events-none absolute inset-[18%_8%] rounded-xl border-2 border-white shadow-[0_0_0_999px_rgba(0,0,0,0.2)]">
              <div className="absolute top-1/2 right-3 left-3 h-0.5 bg-red-500 shadow" />
            </div>
          )}
          {error && (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white">
              {error}
            </div>
          )}
        </div>

        <footer className="space-y-3 p-4">
          <div className="grid grid-cols-2 gap-2 text-sm">
            <p className={isbn ? 'text-green-700' : 'text-muted-foreground'}>
              {isbn && <Check className="mr-1 inline size-4" />}
              ISBN：{isbn ?? '未読取'}
            </p>
            <p
              className={priceCode ? 'text-green-700' : 'text-muted-foreground'}
            >
              {priceCode && <Check className="mr-1 inline size-4" />}
              価格コード：{priceCode ?? '未読取'}
            </p>
          </div>
          {isbn && !priceCode && (
            <Button
              className="w-full"
              variant="outline"
              onClick={finishWithoutPriceCode}
            >
              価格コードなしで進む
            </Button>
          )}
          <p className="text-center text-xs text-muted-foreground">
            価格コードがない本は、ISBNを読み取った後に上のボタンで進めます。
          </p>
        </footer>
      </section>
    </div>
  )
}
