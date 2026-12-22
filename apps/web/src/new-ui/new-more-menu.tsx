import { Ellipsis } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'

import { cn } from '#/lib/utils'
import { useArmedMenu } from './use-armed-menu'

export interface NewMoreMenuItem {
  name: string
  icon: LucideIcon
  /** For what cannot be undone, such as deleting. */
  danger?: boolean
  onChoose: () => void
}

/**
 * ⋯ and the menu it opens under it, as at the top right of a post on
 * Twitter. ⋯ only opens it; choosing an item closes it and does that.
 */
export function NewMoreMenu({
  label,
  items,
  disabled,
  className,
}: {
  /** The button's and the menu's name, such as …の投稿のメニュー. */
  label: string
  items: NewMoreMenuItem[]
  disabled?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const close = useCallback((refocus: boolean) => {
    setOpen(false)
    if (refocus) more.current?.focus()
  }, [])
  return (
    <div ref={root} className={cn('relative shrink-0', className)}>
      <button
        ref={more}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="flex size-9 items-center justify-center rounded-full text-n-muted hover:bg-n-accent/10 hover:text-n-accent focus-visible:outline-2 focus-visible:outline-n-accent"
      >
        <Ellipsis aria-hidden="true" className="size-[18px]" />
      </button>
      {open && <Menu label={label} items={items} root={root} onClose={close} />}
    </div>
  )
}

function Menu({
  label,
  items,
  root,
  onClose,
}: {
  label: string
  items: NewMoreMenuItem[]
  root: React.RefObject<HTMLElement | null>
  onClose: (refocus: boolean) => void
}) {
  const menu = useArmedMenu({ count: items.length, root, onClose })
  return (
    <div
      role="menu"
      aria-label={label}
      onKeyDown={menu.onKeyDown}
      className="absolute top-0 right-0 z-20 w-52 overflow-hidden rounded-2xl border border-n-line bg-n-bg py-2"
    >
      {items.map(({ name, icon: Icon, danger, onChoose }, index) => (
        <button
          key={name}
          type="button"
          role="menuitem"
          className={cn(
            'flex w-full items-center gap-3 px-4 py-2.5 text-left font-bold hover:bg-n-surface focus-visible:bg-n-surface focus-visible:outline-none',
            danger && 'text-n-danger',
          )}
          {...menu.item(index, () => {
            // ⋯ first, so a window opened here gives the focus back to it.
            onClose(true)
            onChoose()
          })}
        >
          <Icon aria-hidden="true" className="size-[18px]" />
          {name}
        </button>
      ))}
    </div>
  )
}
