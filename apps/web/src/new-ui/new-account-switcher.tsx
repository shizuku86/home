import { Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Avatar } from '#/components/avatar'
import type { Persona } from '#/lib/personas/persona'

import { textOf } from '#/lib/text/text'
import newHomeText from '#/text/new-home.gen'

const say = textOf(newHomeText)

/** How long after opening a press is not taken (a double click's second). */
const ARM_MS = 400

/**
 * The list of the user's accounts above the capsule: choosing one acts as
 * it. Closed by choosing, Escape or a press outside `root`; the current
 * account is checked, and choosing it changes nothing.
 */
export function NewAccountSwitcher({
  personas,
  current,
  root,
  onChoose,
  onClose,
}: {
  personas: Persona[]
  current: string | undefined
  root: React.RefObject<HTMLElement | null>
  onChoose: (persona: Persona) => void
  onClose: (refocus: boolean) => void
}) {
  const [armed, setArmed] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const timer = setTimeout(() => setArmed(true), ARM_MS)
    list.current
      ?.querySelector<HTMLElement>(
        '[aria-checked="true"], [role="menuitemradio"]',
      )
      ?.focus()
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) onClose(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose(true)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [root, onClose])
  return (
    <div
      ref={list}
      role="menu"
      aria-label={say('account.list')}
      className={
        'absolute right-0 bottom-full left-0 z-20 mb-2 overflow-hidden rounded-2xl border border-n-line bg-n-bg py-2' +
        (armed ? '' : ' pointer-events-none')
      }
    >
      {personas.map((persona) => {
        const chosen = persona.id === current
        return (
          <button
            key={persona.id}
            type="button"
            role="menuitemradio"
            aria-checked={chosen}
            className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-n-surface focus-visible:bg-n-surface focus-visible:outline-none"
            onClick={() => onChoose(persona)}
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
              className={'size-5 text-n-accent' + (chosen ? '' : ' invisible')}
            />
          </button>
        )
      })}
    </div>
  )
}
