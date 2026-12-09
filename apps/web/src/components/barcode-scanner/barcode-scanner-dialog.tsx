import { useRef } from 'react'

import { Dialog } from '#/components/ui/dialog'
import { useBarcodeCamera } from './use-barcode-camera'
import type { ReadBarcode } from './use-barcode-camera'

/**
 * The window that reads a barcode with the camera: the camera's picture
 * with a frame to aim with, and below it what has been read (`children`).
 * Shown while mounted; the camera stops when it goes.
 */
export function BarcodeScannerDialog({
  title,
  description,
  onRead,
  onClose,
  children,
}: {
  title: string
  description: string
  onRead: (read: ReadBarcode) => void
  onClose: () => void
  children?: React.ReactNode
}) {
  const video = useRef<HTMLVideoElement>(null)
  const error = useBarcodeCamera(video, onRead)
  return (
    <Dialog open description={description} title={title} onClose={onClose}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-black">
        <video
          ref={video}
          className="h-full w-full object-cover"
          muted
          playsInline
        />
        {error ? (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white">
            {error}
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-[18%_8%] rounded-xl border-2 border-white shadow-[0_0_0_999px_rgba(0,0,0,0.2)]">
            <div className="absolute top-1/2 right-3 left-3 h-0.5 bg-red-500 shadow" />
          </div>
        )}
      </div>
      {children && <div className="mt-4 space-y-3">{children}</div>}
    </Dialog>
  )
}
