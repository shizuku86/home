import { Link } from '@tanstack/react-router'

import { Button } from '#/components/ui/button'
import { portfolioOrigin } from '#/lib/personas/persona'
import type { Persona } from '#/lib/personas/persona'

import { textOf } from '#/lib/text/text'
import accountsText from '#/text/accounts.gen'

const say = textOf(accountsText)
/** Which window is open, and for which account. */
export type AccountWindow =
  | { kind: 'add' }
  | { kind: 'handle'; persona: Persona }
  | { kind: 'delete'; persona: Persona }
  | { kind: 'public'; persona: Persona }

/** One account: its name, ID and public page, and what can be changed. */
export function AccountRow({
  persona,
  canDelete,
  onOpen,
}: {
  persona: Persona
  /** Deleting needs the password entered. */
  canDelete: boolean
  onOpen: (open: AccountWindow) => void
}) {
  return (
    <li
      key={persona.id}
      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
    >
      <div className="min-w-0">
        <p className="font-medium break-words">
          {persona.name}
          {persona.first && (
            <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              {say('account-row.span')}
            </span>
          )}
          {persona.public && (
            <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
              {say('account-row.span-2')}
            </span>
          )}
        </p>
        <p className="text-sm text-muted-foreground">@{persona.handle}</p>
        {persona.public && (
          <a
            className="text-xs break-all underline underline-offset-4"
            href={`${portfolioOrigin}/@${persona.handle}`}
            rel="noreferrer"
            target="_blank"
          >
            {`${portfolioOrigin}/@${persona.handle}`}
          </a>
        )}
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" asChild>
          <Link
            search={persona.first ? {} : { account: persona.id }}
            to="/old/settings/profile"
          >
            {say('account-row.link')}
          </Link>
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOpen({ kind: 'handle', persona })}
        >
          {say('account-row.button')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOpen({ kind: 'public', persona })}
        >
          {say('account-row.button-2')}
        </Button>
        {!persona.first && (
          <Button
            size="sm"
            variant="outline"
            disabled={!canDelete}
            onClick={() => onOpen({ kind: 'delete', persona })}
          >
            {say('account-row.button-3')}
          </Button>
        )}
      </div>
    </li>
  )
}
