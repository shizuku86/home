import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'

import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'
import { changeControl, useControl } from '#/lib/control/control-store'
import { errorText } from '#/lib/error-text'

import { textOf } from '#/lib/text/text'
import controlText from '#/text/control.gen'

const say = textOf(controlText)
export const Route = createFileRoute('/old/control')({
  component: Control,
})

/**
 * 制御 (docs/device-control.md): 制御する holds the phone, the tablet and
 * the PC together; 解除する frees them. Each button does only its own
 * thing, so pressing one twice changes nothing more.
 */
function Control() {
  const user = authClient.useSession().data?.user.id
  const control = useControl(user)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const press = async (controlled: boolean) => {
    if (!user) return
    setBusy(true)
    setError('')
    try {
      await changeControl(user, controlled)
    } catch (caught) {
      setError(errorText(caught, say('control.error-text')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto flex max-w-xl flex-col items-center px-5 py-16">
      <h1 className="sr-only">{say('control.h1')}</h1>
      <p
        className="min-h-6 text-sm text-muted-foreground"
        role="status"
        data-testid="control-state"
      >
        {control === undefined
          ? ''
          : control.controlled
            ? say('control.p')
            : say('control.p-2')}
      </p>
      <div className="mt-6 grid w-full gap-4 sm:grid-cols-2">
        <Button
          className="h-24 text-lg"
          disabled={!user || busy}
          onClick={() => void press(true)}
        >
          {say('control.button')}
        </Button>
        <Button
          className="h-24 text-lg"
          variant="outline"
          disabled={!user || busy}
          onClick={() => void press(false)}
        >
          {say('control.button-2')}
        </Button>
      </div>
      <p className="mt-4 min-h-6 text-sm text-red-600" role="alert">
        {error}
      </p>
    </main>
  )
}
