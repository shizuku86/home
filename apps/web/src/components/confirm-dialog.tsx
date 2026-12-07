import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'

/**
 * Asks before something that cannot be undone, in a window that covers
 * the page, so the button that asked cannot be pressed twice into it.
 * While `working` it cannot be closed.
 */
export function ConfirmDialog({
  open,
  title,
  confirmLabel,
  workingLabel,
  working = false,
  error,
  icon,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean
  title: string
  confirmLabel: string
  /** Shown on the button while `working`, such as `削除中…`. */
  workingLabel?: string
  working?: boolean
  error?: string
  icon?: React.ReactNode
  onConfirm: () => void
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <Dialog
      footer={
        <Button
          type="button"
          variant="destructive"
          onClick={onConfirm}
          disabled={working}
        >
          {icon} {working && workingLabel ? workingLabel : confirmLabel}
        </Button>
      }
      open={open}
      title={title}
      onClose={() => {
        if (!working) onClose()
      }}
    >
      <div className="text-sm leading-6">{children}</div>
      {error && (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}
