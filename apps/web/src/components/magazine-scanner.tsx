import { useEffect, useRef, useState } from 'react'
import { Camera, X } from 'lucide-react'

import { parseMagazineCode } from '../../../shared/magazine-code'

import { Button } from '#/components/ui/button'

/** zxing's `ResultMetadataType.UPC_EAN_EXTENSION`: the add-on it read. */
const addOnMetadata = 7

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
  const videoRef = useRef<HTMLVideoElement>(null)
  const completedRef = useRef(false)
  // The camera starts once; a new callback from the page does not restart it.
  const detected = useRef(onDetected)
  detected.current = onDetected
  const [error, setError] = useState<string>()
  const [notMagazine, setNotMagazine] = useState(false)

  useEffect(() => {
    let stop: (() => void) | undefined
    void (async () => {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser')
        if (!videoRef.current) return
        const reader = new BrowserMultiFormatReader()
        const controls = await reader.decodeFromConstraints(
          { audio: false, video: { facingMode: { ideal: 'environment' } } },
          videoRef.current,
          (result) => {
            if (!result || completedRef.current) return
            const code = result.getText().replace(/\D/g, '')
            if (!parseMagazineCode(code)) {
              // An ISBN or a price code: this is a book.
              if (/^(97[89]|19[12])/.test(code)) setNotMagazine(true)
              return
            }
            const addOn = result.getResultMetadata().get(addOnMetadata)
            completedRef.current = true
            detected.current(
              code,
              typeof addOn === 'string' && /^\d{5}$/.test(addOn) ? addOn : null,
            )
          },
        )
        stop = () => controls.stop()
      } catch {
        setError(
          'カメラを開始できませんでした。カメラの許可を確認するか、コードを手入力してください。',
        )
      }
    })()
    return () => stop?.()
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="雑誌のバーコードを読み取る"
    >
      <section className="w-full max-w-lg overflow-hidden rounded-2xl bg-background shadow-2xl">
        <header className="flex items-center justify-between p-4">
          <div>
            <h2 className="flex items-center gap-2 font-semibold">
              <Camera className="size-5" /> 雑誌のバーコードを読み取る
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              裏表紙の「491」から始まるバーコードを、右側の短いバーコードまで入れて写してください。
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
        <footer className="p-4">
          <p
            className="text-center text-xs text-muted-foreground"
            role="status"
          >
            {notMagazine
              ? '本のバーコードです。本は「本」のページで登録してください。'
              : '価格が読み取れなかったときは、あとで入力できます。'}
          </p>
        </footer>
      </section>
    </div>
  )
}
