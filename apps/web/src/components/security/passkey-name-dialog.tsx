import { useId } from 'react'
import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'

/**
 * Names a passkey: a new one right after it is added, or one renamed.
 * Closing it keeps the name it had; it cannot be closed while saving.
 */
export function PasskeyNameDialog({
  open,
  name,
  busy,
  error,
  onNameChange,
  onSave,
  onClose,
}: {
  open: boolean
  name: string
  busy: boolean
  /** Why the name was not saved; the passkey itself is kept. */
  error?: string
  onNameChange: (name: string) => void
  onSave: () => void
  onClose: () => void
}) {
  const formId = useId()
  return (
    <Dialog
      description="登録した Passkey を識別できる名前に変更できます。"
      footer={
        <Button disabled={busy || !name.trim()} form={formId} type="submit">
          名前を保存
        </Button>
      }
      open={open}
      title="Passkey の名前"
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault()
          onSave()
        }}
      >
        <label className="text-sm font-medium" htmlFor={`${formId}-name`}>
          名前
        </label>
        <input
          autoFocus
          className={`${inputClassName} mt-1.5`}
          disabled={busy}
          id={`${formId}-name`}
          maxLength={64}
          placeholder="例：iPhone、自宅PC"
          value={name}
          onChange={(event) => onNameChange(event.target.value)}
        />
        {error && (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  )
}
