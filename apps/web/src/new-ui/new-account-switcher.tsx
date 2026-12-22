import { Check } from 'lucide-react'

import { Avatar } from '#/components/avatar'
import type { Persona } from '#/lib/personas/persona'
import { cn } from '#/lib/utils'
import { useArmedMenu } from './use-armed-menu'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

/**
 * The list of the user's accounts by the capsule: choosing one acts as
 * it. Closed by choosing, Escape, Tab or a press outside `root`, none of
 * them taken in the first moment after opening. The current account is
 * checked, and choosing it changes nothing. Arrow keys, Home and End move
 * between the accounts.
 */
export function NewAccountSwitcher({
  personas,
  current,
  root,
  placement,
  onChoose,
  onClose,
}: {
  personas: Persona[]
  current: string | undefined
  root: React.RefObject<HTMLElement | null>
  /** Above the capsule (the left column) or below it (a bar at the top). */
  placement: 'above' | 'below' | 'above-wide'
  onChoose: (persona: Persona) => void
  onClose: (refocus: boolean) => void
}) {
  const menu = useArmedMenu({
    count: personas.length,
    start: Math.max(
      0,
      personas.findIndex((persona) => persona.id === current),
    ),
    root,
    onClose,
  })

  return (
    <div
      role="menu"
      aria-label={say('account.list')}
      onKeyDown={menu.onKeyDown}
      className={cn(
        'absolute z-20 overflow-hidden rounded-2xl border border-n-line bg-n-bg py-2',
        placement === 'above-wide' && 'right-0 bottom-full left-0 mb-2',
        placement === 'above' && 'bottom-full left-0 mb-2 w-72',
        placement === 'below' && 'top-full left-0 mt-2 w-72',
      )}
    >
      {personas.map((persona, index) => {
        const chosen = persona.id === current
        return (
          <button
            key={persona.id}
            type="button"
            role="menuitemradio"
            aria-checked={chosen}
            className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-n-surface focus-visible:bg-n-surface focus-visible:outline-none"
            {...menu.item(index, () => onChoose(persona))}
          >
            <Avatar
              name={persona.name}
              url={persona.iconUrl}
              className="bg-n-line text-n-muted"
            />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-bold">{persona.name}</span>
              <span className="block truncate text-n-muted">
                @{persona.handle}
              </span>
            </span>
            <Check
              aria-hidden="true"
              className={cn('size-5 text-n-accent', !chosen && 'invisible')}
            />
          </button>
        )
      })}
    </div>
  )
}
