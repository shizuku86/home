import { cn } from '#/lib/utils'
import type { BlockCommand } from './block-commands'

import { textOf } from '#/lib/text/text'
import markdownEditorText from '#/text/markdown-editor.gen'

const say = textOf(markdownEditorText)
/** The blocks to insert, as found, with the one the keys point at. */
export function BlockMenu({
  found,
  active,
  left,
  top,
  menuRef,
  onKeyDown,
  onRun,
  onHover,
}: {
  found: BlockCommand[]
  active: number
  left: number
  top: number
  menuRef: React.RefObject<HTMLDivElement | null>
  onKeyDown: (event: React.KeyboardEvent) => void
  onRun: (command: BlockCommand) => void
  onHover: (index: number) => void
}) {
  return (
    <div
      aria-label={say('block-menu.aria-label')}
      className="absolute z-30 max-h-72 w-64 overflow-y-auto rounded-lg border bg-background p-1 shadow-lg"
      ref={menuRef}
      role="menu"
      onKeyDown={onKeyDown}
      style={{ left: Math.max(0, left), top }}
    >
      {found.length ? (
        found.map((command, index) => (
          <button
            className={cn(
              'flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm [&_svg]:size-4 [&_svg]:shrink-0',
              index === active ? 'bg-accent' : 'hover:bg-accent',
            )}
            key={command.label}
            role="menuitem"
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onRun(command)}
            onMouseEnter={() => onHover(index)}
          >
            {command.icon}
            <span>
              <span className="block font-medium">{command.label}</span>
              <span className="block text-xs text-muted-foreground">
                {command.hint}
              </span>
            </span>
          </button>
        ))
      ) : (
        <p className="px-2 py-1.5 text-sm text-muted-foreground">
          {say('block-menu.p')}
        </p>
      )}
    </div>
  )
}
