import { useId, useState } from 'react'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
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
      title={say('link-dialog.title')}
      onClose={close}
      footer={
        <Button type="submit" form={formId}>
          {say('link-dialog.button')}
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
            setError(say('link-dialog.set-error'))
            return
          }
          setUrl('')
          setError('')
          onLink(address)
        }}
      >
        <label className="block text-sm font-medium" htmlFor={`${formId}-url`}>
          {say('link-dialog.label')}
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
        <FormAlert className="mt-1.5" message={error} />
      </form>
    </Dialog>
  )
}
