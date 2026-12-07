import { useId, useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'

/** Asks for a link's address: http:// or https:// only. */
export function LinkDialog({
  open,
  onLink,
  onClose,
}: {
  open: boolean
  onLink: (url: string) => void
  onClose: () => void
}) {
  const formId = useId()
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const close = () => {
    setUrl('')
    setError('')
    onClose()
  }
  return (
    <Dialog
      open={open}
      title="リンクを入れる"
      onClose={close}
      footer={
        <Button type="submit" form={formId}>
          リンクにする
        </Button>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault()
          // Drawn where the editor is: a form around it must not submit.
          event.stopPropagation()
          const address = url.trim()
          if (!/^https?:\/\/\S+$/i.test(address)) {
            setError('http:// か https:// で始まるURLを入れてください。')
            return
          }
          setUrl('')
          setError('')
          onLink(address)
        }}
      >
        <label className="block text-sm font-medium" htmlFor={`${formId}-url`}>
          リンク先のURL
        </label>
        <input
          autoFocus
          className={`${inputClassName} mt-1.5`}
          id={`${formId}-url`}
          inputMode="url"
          placeholder="https://…"
          type="text"
          value={url}
          onChange={(event) => {
            setUrl(event.target.value)
            setError('')
          }}
        />
        {error && (
          <p className="mt-1.5 text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  )
}
