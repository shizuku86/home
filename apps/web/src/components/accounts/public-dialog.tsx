import { useState } from 'react'

import { Button } from '#/components/ui/button'
import { Dialog } from '#/components/ui/dialog'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { portfolioOrigin } from '#/lib/personas/persona'
import type { Persona } from '#/lib/personas/persona'
import { useAccountAction } from './use-account-action'
import { FormAlert } from '#/components/form-alert'

import { textOf } from '#/lib/text/text'
import accountsText from '#/text/accounts.gen'

const say = textOf(accountsText)
type Audience = 'followers' | 'anyone'

/**
 * Who sees the account's page (docs/accounts-design.md 4, A3): accepted
 * followers only, or anyone at portfolio.shizuku86.com/@handle.
 */
export function PublicDialog({
  persona,
  onClose,
  onSave,
}: {
  persona: Persona | undefined
  onClose: () => void
  onSave: (persona: Persona, shown: boolean) => Promise<void>
}) {
  const [audience, setAudience] = useState<Audience>('followers')
  const [shownFor, setShownFor] = useState<string>()
  // Starts from the account's current choice each time it opens.
  if (persona && shownFor !== persona.id) {
    setShownFor(persona.id)
    setAudience(persona.public ? 'anyone' : 'followers')
  }
  const close = () => {
    setShownFor(undefined)
    action.reset()
    onClose()
  }
  const action = useAccountAction(close)
  const changed = persona && (audience === 'anyone') !== persona.public
  return (
    <Dialog
      open={persona !== undefined}
      title={say('public-dialog.title', { value: persona?.name ?? '' })}
      onClose={() => {
        if (!action.busy) close()
      }}
      footer={
        <Button
          disabled={action.busy || !changed}
          onClick={() => {
            if (persona)
              void action.run(() => onSave(persona, audience === 'anyone'))
          }}
        >
          {action.busy
            ? say('handle-dialog.button')
            : say('handle-dialog.button-2')}
        </Button>
      }
    >
      <SegmentedControl
        disabled={action.busy}
        label={say('public-dialog.label')}
        options={[
          { value: 'followers', label: say('public-dialog.label-2') },
          { value: 'anyone', label: say('public-dialog.label-3') },
        ]}
        value={audience}
        onChange={setAudience}
      />
      <div className="mt-3 grid gap-2 text-sm leading-6">
        <p>
          {say('public-dialog.p')}{' '}
          <span className="break-all">
            {portfolioOrigin}/@{persona?.handle}
          </span>{' '}
          {say('public-dialog.p-2')}
        </p>
        <p>
          {say('public-dialog.p-3', {
            value: persona?.first
              ? say('public-dialog.p-4')
              : say('public-dialog.p-5'),
          })}
        </p>
        <p className="text-muted-foreground">{say('public-dialog.p-6')}</p>
      </div>
      <FormAlert className="mt-3" message={action.error} />
    </Dialog>
  )
}
