import { useId, useRef, useState } from 'react'
import { Check, Plus, X } from 'lucide-react'

import { newAuthor } from '#/components/author-input'
import { useBarcodeCamera } from '#/components/barcode-scanner/use-barcode-camera'
import type { ReadBarcode } from '#/components/barcode-scanner/use-barcode-camera'
import type { ScannedBookCodes } from '#/components/barcode-scanner/isbn-scanner'
import { cn } from '#/lib/utils'
import { contributorRoles } from '../../../../../shared/book-contributors'
import type { Contributor } from '../../../../../shared/book-contributors'
import { hasEan13CheckDigit } from '../../../../../shared/ean13'
import { looksLikePriceCode } from '../../../../../shared/price-code'
import { newButtonLook } from '../../new-button-look'
import { NewDialog } from '../../new-dialog'
import { newFieldLook } from '../../new-field-look'

import { textOf } from '#/lib/text/text'
import newLibraryRegisterText from '#/text/new-library-register.gen'

const say = textOf(newLibraryRegisterText)

/** A one-line box of the form, a little lower than the usual field. */
export const registerField = cn(newFieldLook, 'h-10 w-full text-n-sm')

/**
 * A labelled box of the form; `group` for several boxes under one name
 * (the authors); `wide` spans both columns.
 */
export function RegisterField({
  label,
  optional = false,
  wide = false,
  group = false,
  hint,
  children,
}: {
  label: string
  optional?: boolean
  wide?: boolean
  group?: boolean
  hint?: React.ReactNode
  children: React.ReactNode
}) {
  const labelId = useId()
  const name = (
    <span id={labelId} className="mb-1 block text-n-xs font-bold">
      {label}
      {optional && (
        <span className="ml-1 font-normal text-n-muted">{say('optional')}</span>
      )}
    </span>
  )
  const note = hint && (
    <span className="mt-1 block text-n-xs text-n-muted">{hint}</span>
  )
  const place = cn('block min-w-0', wide && 'sm:col-span-2')
  return group ? (
    <div role="group" aria-labelledby={labelId} className={place}>
      {name}
      {children}
      {note}
    </div>
  ) : (
    <label className={place}>
      {name}
      {children}
      {note}
    </label>
  )
}

/**
 * The authors, one row each: the name (the library's names offered), the
 * role, and × to remove that row; 著者を追加 adds a row.
 */
export function AuthorRows({
  authors,
  suggestions,
  onChange,
}: {
  authors: Contributor[]
  suggestions: readonly string[]
  onChange: (authors: Contributor[]) => void
}) {
  const listId = useId()
  const update = (index: number, patch: Partial<Contributor>) =>
    onChange(
      authors.map((author, current) =>
        current === index ? { ...author, ...patch } : author,
      ),
    )
  return (
    <div className="grid gap-2">
      {authors.map((author, index) => (
        <div key={index} className="flex gap-2">
          <input
            aria-label={say('author-name', { n: index + 1 })}
            list={listId}
            className={cn(registerField, 'min-w-0 flex-1')}
            value={author.name}
            onChange={(event) => update(index, { name: event.target.value })}
          />
          <select
            aria-label={say('author-role', { n: index + 1 })}
            className={cn(registerField, 'w-28 shrink-0 px-2')}
            value={author.role ?? ''}
            onChange={(event) =>
              update(index, { role: event.target.value || null })
            }
          >
            <option value="">{say('author-no-role')}</option>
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
          <button
            type="button"
            aria-label={say('author-remove', { n: index + 1 })}
            className="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
            onClick={() =>
              onChange(authors.filter((_, current) => current !== index))
            }
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        className={newButtonLook(
          'secondary',
          'h-8 gap-1 justify-self-start px-3 text-n-sm',
        )}
        onClick={() => onChange([...authors, newAuthor()])}
      >
        <Plus aria-hidden="true" className="size-4" />
        {say('author-add')}
      </button>
      <datalist id={listId}>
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
 * The tags: a box whose text (`、` or `,` between several) is added by
 * 追加 or Enter, and the tags so far, each with × to take it off (unless
 * not `removable`: there a stray tap never drops one).
 */
export function TagRows({
  tags,
  suggestions,
  onChange,
  removable = true,
  disabled = false,
  label = say('tags'),
}: {
  tags: string[]
  suggestions: readonly string[]
  onChange: (tags: string[]) => void
  removable?: boolean
  disabled?: boolean
  /** The box's name, read out. */
  label?: string
}) {
  const listId = useId()
  const [text, setText] = useState('')
  const add = () => {
    if (disabled) return
    const added = text
      .split(/[,、]/)
      .map((tag) => tag.trim())
      .filter(Boolean)
    if (!added.length) return
    setText('')
    const next = [...new Set([...tags, ...added])]
    if (next.length > tags.length) onChange(next)
  }
  return (
    <div>
      <div className="flex gap-2">
        <input
          aria-label={label}
          list={listId}
          className={cn(registerField, 'min-w-0 flex-1')}
          placeholder={say('tag-placeholder')}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              add()
            }
          }}
        />
        <button
          type="button"
          disabled={disabled || !text.trim()}
          className={newButtonLook('secondary', 'h-10 shrink-0 px-4 text-n-sm')}
          onClick={add}
        >
          {say('tag-add')}
        </button>
      </div>
      <datalist id={listId}>
        {suggestions
          .filter((tag) => !tags.includes(tag))
          .map((tag) => (
            <option key={tag} value={tag} />
          ))}
      </datalist>
      {tags.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li
              key={tag}
              className={cn(
                'inline-flex h-8 items-center gap-1 rounded-full border border-n-line pl-3 text-n-sm',
                removable ? 'pr-1' : 'pr-3',
              )}
            >
              {tag}
              {removable && (
                <button
                  type="button"
                  aria-label={say('tag-remove', { tag })}
                  className="flex size-6 items-center justify-center rounded-full hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent"
                  onClick={() => onChange(tags.filter((item) => item !== tag))}
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * The camera, in a window of its own over the form's: it reads the ISBN,
 * then the price code under it; a book without one goes on from
 * 価格コードなしで進む once the ISBN is read.
 */
export function IsbnCamera({
  onClose,
  onDetected,
}: {
  onClose: () => void
  onDetected: (codes: ScannedBookCodes) => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const isbnRef = useRef<string | undefined>(undefined)
  const priceRef = useRef<string | undefined>(undefined)
  const done = useRef(false)
  const [isbn, setIsbn] = useState<string>()
  const [priceCode, setPriceCode] = useState<string>()
  const error = useBarcodeCamera(video, ({ code }: ReadBarcode) => {
    if (done.current || !hasEan13CheckDigit(code)) return
    if (/^(978|979)/.test(code)) {
      isbnRef.current = code
      setIsbn(code)
    } else if (looksLikePriceCode(code)) {
      priceRef.current = code
      setPriceCode(code)
    } else return
    if (isbnRef.current && priceRef.current) {
      done.current = true
      onDetected({ isbn: isbnRef.current, priceCode: priceRef.current })
    }
  })
  const read = (value: string | undefined, text: string) => (
    <p className={cn('flex items-center gap-1', !value && 'text-n-muted')}>
      {value && <Check aria-hidden="true" className="size-4 text-n-accent" />}
      {text}
    </p>
  )
  return (
    <NewDialog
      title={say('camera-title')}
      description={say('camera-description')}
      onClose={onClose}
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-n-ink">
        <video
          ref={video}
          muted
          playsInline
          className="h-full w-full object-cover"
        />
        {error ? (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-n-sm text-n-bg">
            {error}
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-[18%_8%] rounded-xl border-2 border-n-bg" />
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-n-sm">
        {read(
          isbn,
          say('camera-isbn', { value: isbn ?? say('camera-unread') }),
        )}
        {read(
          priceCode,
          say('camera-price', { value: priceCode ?? say('camera-unread') }),
        )}
      </div>
      {/* Kept in its place while hidden, so nothing moves under the finger. */}
      <button
        type="button"
        disabled={!isbn || !!priceCode}
        className={newButtonLook(
          'secondary',
          cn('mt-3 h-9 w-full text-n-sm', !(isbn && !priceCode) && 'invisible'),
        )}
        onClick={() => {
          if (!isbnRef.current || done.current) return
          done.current = true
          onDetected({ isbn: isbnRef.current })
        }}
      >
        {say('camera-skip')}
      </button>
      <p className="mt-2 text-center text-n-xs text-n-muted">
        {say('camera-note')}
      </p>
    </NewDialog>
  )
}
