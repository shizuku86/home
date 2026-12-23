import { useState } from 'react'

import { errorText } from '#/lib/error-text'
import { useListDefaults } from '#/lib/book-list/use-list-defaults'
import { useKeyring } from '#/lib/keys/keyring-context'
import type { Persona } from '#/lib/personas/persona'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import type { ShelfSettings } from '#/lib/shelf/shelf-settings'
import { cn } from '#/lib/utils'
import { bookSorts, ownerSorts } from '../../../../shared/book-sorts'
import type { BookSort } from '../../../../shared/book-sorts'
import { fallbackListDefaults } from '../../../../shared/list-view'
import type { ListDefaults } from '../../../../shared/list-view'
import { NewUnlockForm } from '../keys/new-unlock-form'
import { newLibraryDefaults } from '../library/library-defaults'
import { useNewAccount } from '../new-account-context'
import { NewChoice } from '../new-choice'
import { newFieldLook } from '../new-field-look'
import { SettingsSection } from './settings-section'

import { textOf } from '#/lib/text/text'
import newSettingsText from '#/text/new-settings.gen'

const say = textOf(newSettingsText)

/**
 * 蔵書・本棚: how the library opens for its owner (and others' shelves
 * for them), and how each account shows its shelf to others. Both are
 * kept in the vault, so the keys must be open. Magazines are left as they
 * are (the new UI has none).
 */
export function LibrarySettings() {
  const keyring = useKeyring()
  if (keyring.status === 'loading' || keyring.status === 'signed-out')
    return null
  const unlocked = keyring.status === 'unlocked'
  const gate =
    keyring.status === 'locked' ? (
      <div className="mt-3">
        <p className="text-n-sm text-n-muted">{say('library.locked')}</p>
        <NewUnlockForm />
      </div>
    ) : keyring.status === 'error' ? (
      <p role="alert" className="mt-3 text-n-sm text-n-danger">
        {keyring.error}
      </p>
    ) : null
  return (
    <>
      <SettingsSection
        title={say('library.own')}
        lead={say('library.own-lead')}
      >
        {unlocked ? <OwnView /> : gate}
      </SettingsSection>
      <SettingsSection
        title={say('library.shelf')}
        lead={say('library.shelf-lead')}
      >
        {unlocked && <Shelves />}
      </SettingsSection>
    </>
  )
}

/** A change saved at once, its result said under it. */
function useSave() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const run = async (change: () => Promise<void>) => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await change()
      setNotice(say('library.saved'))
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      setBusy(false)
    }
  }
  const line = (
    <p
      role={error ? 'alert' : 'status'}
      className={cn(
        'mt-2 min-h-5 text-n-sm',
        error ? 'text-n-danger' : 'text-n-muted',
      )}
    >
      {error || notice}
    </p>
  )
  return { busy, run, line }
}

function OwnView() {
  const { defaults, save } = useListDefaults('books', newLibraryDefaults)
  const { busy, run, line } = useSave()
  return (
    <>
      <ViewFields
        value={defaults}
        disabled={busy}
        onChange={(patch) => void run(() => save({ ...defaults, ...patch }))}
      />
      {line}
    </>
  )
}

/**
 * 並び順 (a list of many), まとめ方 and 表示 (one of two each). Cards,
 * which the new UI no longer has, show as covers. `shared`: for a shelf
 * others see, so not by what only the owner has.
 */
function ViewFields({
  value,
  shared = false,
  disabled,
  onChange,
}: {
  value: ListDefaults
  shared?: boolean
  disabled?: boolean
  onChange: (patch: Partial<ListDefaults>) => void
}) {
  return (
    <div className="mt-3 grid gap-3">
      <label className="flex items-center gap-2">
        <span className="shrink-0 text-n-xs font-bold text-n-muted">
          {say('library.sort')}
        </span>
        <select
          value={value.sort}
          disabled={disabled}
          className={cn(newFieldLook, 'h-9 min-w-0 text-n-sm')}
          onChange={(event) =>
            onChange({ sort: event.target.value as BookSort })
          }
        >
          {Object.entries(bookSorts)
            .filter(([sort]) => !shared || !ownerSorts.has(sort as BookSort))
            .map(([sort, label]) => (
              <option key={sort} value={sort}>
                {label}
              </option>
            ))}
        </select>
      </label>
      <NewChoice
        legend={say('library.group')}
        options={[
          { value: 'book', label: say('library.group-book') },
          { value: 'series', label: say('library.group-series') },
        ]}
        value={value.group}
        disabled={disabled}
        onChange={(group) => onChange({ group })}
      />
      <NewChoice
        legend={say('library.layout')}
        options={[
          { value: 'cover', label: say('library.layout-cover') },
          { value: 'table', label: say('library.layout-table') },
        ]}
        value={value.layout === 'table' ? 'table' : 'cover'}
        disabled={disabled}
        onChange={(layout) => onChange({ layout })}
      />
    </div>
  )
}

function Shelves() {
  const { personas } = useNewAccount()
  if (!personas)
    return (
      <p role="status" className="mt-3 text-n-sm text-n-muted">
        {say('library.loading')}
      </p>
    )
  return (
    <ul className="mt-3 grid gap-2">
      {personas.map((persona) => (
        <ShelfPart key={persona.id} persona={persona} />
      ))}
    </ul>
  )
}

/** One account's shelf: which books it shows, and how it opens. */
function ShelfPart({ persona }: { persona: Persona }) {
  const { shelfSettings, setShelfSettings } = useSealedLibrary()
  const settings = shelfSettings(persona.id)
  const { busy, run, line } = useSave()
  const save = (next: ShelfSettings) =>
    void run(() => setShelfSettings(persona.id, next))
  const books = settings.view.books
  return (
    <li
      aria-label={persona.name}
      className="rounded-xl border border-n-line px-3 py-2.5"
    >
      <p className="font-bold [overflow-wrap:anywhere]">
        {persona.name}
        <span className="ml-2 text-n-sm font-normal text-n-muted">
          @{persona.handle}
        </span>
      </p>
      <div className="mt-2 grid gap-3">
        <div>
          <NewChoice
            legend={say('library.which')}
            options={[
              { value: 'all', label: say('library.which-all') },
              { value: 'rated', label: say('library.which-rated') },
            ]}
            value={settings.ratedOnly ? 'rated' : 'all'}
            disabled={busy}
            onChange={(which) =>
              save({ ...settings, ratedOnly: which === 'rated' })
            }
          />
          <p className="mt-1 text-n-xs text-n-muted">
            {say('library.which-note')}
          </p>
        </div>
        <NewChoice
          legend={say('library.opens')}
          options={[
            { value: 'viewer', label: say('library.opens-viewer') },
            { value: 'mine', label: say('library.opens-mine') },
          ]}
          value={books ? 'mine' : 'viewer'}
          disabled={busy}
          onChange={(opens) =>
            save({
              ...settings,
              view: {
                ...settings.view,
                books:
                  opens === 'mine' ? { ...fallbackListDefaults } : undefined,
              },
            })
          }
        />
        {/* The room stays while left to the viewer, so nothing moves. */}
        <div
          aria-hidden={!books}
          className={cn('-mt-3 pl-4', !books && 'invisible')}
        >
          <ViewFields
            shared
            value={books ?? fallbackListDefaults}
            disabled={busy || !books}
            onChange={(patch) =>
              save({
                ...settings,
                view: {
                  ...settings.view,
                  books: { ...(books ?? fallbackListDefaults), ...patch },
                },
              })
            }
          />
        </div>
      </div>
      {line}
    </li>
  )
}
