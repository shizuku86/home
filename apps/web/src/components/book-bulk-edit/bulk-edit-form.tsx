import { useMemo, useState } from 'react'

import { ConfirmDialog } from '#/components/confirm-dialog'
import { Button } from '#/components/ui/button'
import { StatusMessage } from '#/components/status-message'
import type { Notice } from '#/components/status-message'
import type { ListedBook } from '#/lib/library-cache'
import { useLibraryCache } from '#/lib/library-cache-provider'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { ShownToError } from '#/lib/shown-to'
import { emptiedFields, emptyDraft, missingTags, summary } from './bulk-draft'
import type { Draft } from './bulk-draft'
import { BulkFieldControl } from './bulk-field-control'
import { fields } from './bulk-fields'
import type { Field } from './bulk-fields'
import { bulkSuggestions } from './bulk-suggestions'
import { saveBulkEdit } from './save-bulk-edit'

import { textOf } from '#/lib/text/text'
import bookBulkEditText from '#/text/book-bulk-edit.gen'

const say = textOf(bookBulkEditText)
const available = Object.keys(fields) as Field[]

/** The settings to change, each with what it becomes, and applying them. */
export function BulkEditForm({
  books,
  selectedIds,
}: {
  books: ListedBook[]
  selectedIds: ReadonlySet<string>
}) {
  const cache = useLibraryCache()
  const { syncShelf } = useSealedLibrary()
  const [chosen, setChosen] = useState<ReadonlySet<Field>>(new Set())
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<Notice>()
  /** The fields that would be emptied, asked about before applying. */
  const [emptying, setEmptying] = useState<Field[]>([])
  const count = selectedIds.size
  const picked = available.filter((field) => chosen.has(field))
  const suggestions = useMemo(
    () => bulkSuggestions(books, selectedIds),
    [books, selectedIds],
  )
  const untagged = missingTags(picked, draft)

  const toggle = (field: Field, on: boolean) => {
    setMessage(undefined)
    setChosen((current) => {
      const next = new Set(current)
      if (on) next.add(field)
      else next.delete(field)
      return next
    })
  }

  async function apply() {
    if (!picked.length || untagged || count === 0) return
    const emptied = emptiedFields(picked, draft)
    if (emptied.length) {
      setEmptying(emptied)
      return
    }
    await commit()
  }

  async function commit() {
    setSaving(true)
    setMessage(undefined)
    try {
      const updated = await saveBulkEdit({
        ids: new Set(selectedIds),
        chosen: picked,
        draft,
        syncShelf,
      })
      const done = say('bulk-edit-form.done', {
        updated,
        join: picked
          .map((field) =>
            say('bulk-edit-form.text-3', {
              value: fields[field],
              summary: summary(field, draft),
            }),
          )
          .join(say('bulk-edit-form.join')),
      })
      setMessage({ text: done })
      // Nothing stays chosen, so a second press changes nothing by mistake.
      setChosen(new Set())
      setDraft(emptyDraft)
      void cache.refresh()
    } catch (cause) {
      setMessage({
        error: true,
        text:
          cause instanceof ShownToError && cause.step === 'shelf'
            ? say('bulk-edit-form.text')
            : say('bulk-edit-form.text-2'),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void apply()
      }}
    >
      <p className="text-sm text-muted-foreground">{say('bulk-edit-form.p')}</p>
      <div className="grid gap-2">
        {available.map((field) => (
          <fieldset
            className="rounded-lg border px-3 py-2"
            data-testid={`bulk-field-${field}`}
            key={field}
          >
            <label className="flex min-h-9 items-center gap-2 text-sm font-medium">
              <input
                checked={chosen.has(field)}
                className="size-4"
                type="checkbox"
                onChange={(event) => toggle(field, event.target.checked)}
              />
              {fields[field]}
            </label>
            {chosen.has(field) && (
              <div className="mt-1 pb-1">
                <BulkFieldControl
                  field={field}
                  draft={draft}
                  suggestions={suggestions}
                  onChange={setDraft}
                />
              </div>
            )}
          </fieldset>
        ))}
      </div>
      <StatusMessage message={message} />
      <div className="flex justify-end">
        <Button
          disabled={saving || count === 0 || !picked.length || untagged}
          type="submit"
        >
          {saving
            ? say('bulk-edit-form.button')
            : picked.length
              ? say('bulk-edit-form.button-2', { count, length: picked.length })
              : say('bulk-edit-form.button-3')}
        </Button>
      </div>
      <ConfirmDialog
        open={emptying.length > 0}
        title={say('bulk-edit-form.title')}
        confirmLabel={say('bulk-edit-form.confirm-label')}
        onConfirm={() => {
          setEmptying([])
          void commit()
        }}
        onClose={() => setEmptying([])}
      >
        <p>
          {say('bulk-edit-form.p-2', {
            count,
            join: emptying
              .map((field) => fields[field])
              .join(say('bulk-draft.join')),
          })}
        </p>
      </ConfirmDialog>
    </form>
  )
}
