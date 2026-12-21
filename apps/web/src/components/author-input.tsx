import { Plus, X } from 'lucide-react'

import { authorRole, contributorRoles } from '../../../shared/book-contributors'
import type { Contributor } from '../../../shared/book-contributors'

import { inputClassName } from '#/components/auth-card'
import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'

import { textOf } from '#/lib/text/text'
import appText from '#/text/app.gen'

const say = textOf(appText)
interface AuthorInputProps {
  id: string
  authors: Contributor[]
  /** Names already in the library, offered while typing. */
  suggestions?: string[]
  onChange: (authors: Contributor[]) => void
}

/**
 * One row per contributor, so names never need comma separators. Each name
 * field offers the names already in the library.
 */
export function AuthorInput({
  id,
  authors,
  suggestions = [],
  onChange,
}: AuthorInputProps) {
  function update(index: number, patch: Partial<Contributor>) {
    onChange(
      authors.map((author, current) =>
        current === index ? { ...author, ...patch } : author,
      ),
    )
  }

  return (
    <div className="grid gap-2" id={id}>
      {authors.map((author, index) => (
        <div className="flex gap-2" key={index}>
          <input
            aria-label={say('author-input.aria-label', { value: index + 1 })}
            className={cn(inputClassName, 'min-w-0 flex-1')}
            list={`${id}-names`}
            placeholder={say('author-input.placeholder')}
            value={author.name}
            onChange={(event) => update(index, { name: event.target.value })}
          />
          <select
            aria-label={say('author-input.aria-label-2', { value: index + 1 })}
            className={cn(inputClassName, 'w-28 shrink-0 px-2')}
            value={author.role ?? ''}
            onChange={(event) =>
              update(index, { role: event.target.value || null })
            }
          >
            <option value="">{say('author-input.option')}</option>
            {contributorRoles.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
            {author.role &&
              !(contributorRoles as readonly string[]).includes(
                author.role,
              ) && <option value={author.role}>{author.role}</option>}
          </select>
          <Button
            aria-label={say('author-input.aria-label-3', { value: index + 1 })}
            className="shrink-0"
            size="icon"
            type="button"
            variant="outline"
            onClick={() =>
              onChange(authors.filter((_, current) => current !== index))
            }
          >
            <X />
          </Button>
        </div>
      ))}
      <Button
        className="justify-self-start"
        size="sm"
        type="button"
        variant="outline"
        onClick={() => onChange([...authors, newAuthor()])}
      >
        <Plus /> {say('author-input.button')}
      </Button>
      <datalist id={`${id}-names`}>
        {suggestions
          .filter((name) => !authors.some((author) => author.name === name))
          .map((name) => (
            <option key={name} value={name} />
          ))}
      </datalist>
    </div>
  )
}

/**
 * A row for one more author. The role is data, kept in the catalogs'
 * spelling whatever the language shown.
 */
export const newAuthor = (): Contributor => ({ name: '', role: authorRole })

/** `夏目漱石、鈴木一郎（訳者）`: the common author role is left implicit. */
export function formatAuthors(
  authors: { name: string; role?: string | null }[],
) {
  return authors
    .map((author) =>
      author.role && author.role !== authorRole
        ? say('author-input.text', { name: author.name, role: author.role })
        : author.name,
    )
    .join(say('author-input.join'))
}

/** Drop blank rows before sending; the API normalizes the rest. */
export function authorsForRequest(authors: Contributor[]) {
  return authors
    .map((author) => ({ name: author.name.trim(), role: author.role }))
    .filter((author) => author.name)
}
