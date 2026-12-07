import { useEffect, useRef, useState } from 'react'

import type { Selection } from '#/components/book-list/selection'
import { readStored, writeStored } from '#/lib/stored'

/**
 * Books chosen for a bulk change. Every book carries its own check box,
 * so there is no mode to enter or leave. The choice survives a trip to
 * another page in the same tab; a shared shelf has none.
 */
export function useBookSelection(shared: boolean) {
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const selectionRestored = useRef(false)
  useEffect(() => {
    if (shared) return
    const saved = readStored<string[]>('session', 'selection')
    if (saved?.length) setSelected(new Set(saved))
    selectionRestored.current = true
  }, [shared])
  useEffect(() => {
    if (selectionRestored.current && !shared)
      writeStored(
        'session',
        'selection',
        selected.size ? [...selected] : undefined,
      )
  }, [selected, shared])
  const selection: Selection = {
    any: selected.size > 0,
    state: (ids) => {
      const count = ids.filter((id) => selected.has(id)).length
      return count === 0 ? 'none' : count === ids.length ? 'all' : 'some'
    },
    toggle: (ids) =>
      setSelected((current) => {
        const next = new Set(current)
        const all = ids.every((id) => current.has(id))
        for (const id of ids) {
          if (all) next.delete(id)
          else next.add(id)
        }
        return next
      }),
  }
  return { selected, selection, clear: () => setSelected(new Set()) }
}
