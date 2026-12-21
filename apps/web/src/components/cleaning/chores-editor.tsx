import { useState } from 'react'
import { Plus } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { EditorFooter } from '#/components/day-checks/editor-footer'
import { RowControls } from '#/components/day-checks/row-controls'
import { Button } from '#/components/ui/button'
import { defaultChores, MOST_CHORES } from '#/lib/cleaning/cleaning-chores'
import type { Chore } from '#/lib/cleaning/cleaning-types'
import { LONGEST_LABEL, labelOf } from '#/lib/day-checks/check-labels'
import { moved } from '#/lib/day-checks/moved'

import { textOf } from '#/lib/text/text'
import cleaningText from '#/text/cleaning.gen'

const say = textOf(cleaningText)
/** The chores to save, or what is wrong with the draft. */
function choresOfDraft(
  draft: Chore[],
): { chores: Chore[] } | { error: string } {
  if (draft.length === 0) return { error: say('chores-editor.error') }
  const chores: Chore[] = []
  for (const [index, row] of draft.entries()) {
    const label = labelOf(row.label)
    if (!label)
      return {
        error: say('chores-editor.error-2', {
          value: index + 1,
          LONGESTLABEL: LONGEST_LABEL,
        }),
      }
    chores.push({ id: row.id, label })
  }
  return { chores }
}

/**
 * The chores: names, order, chores added and taken out. Nothing is kept
 * until 保存する.
 */
export function ChoresEditor({
  chores,
  busy,
  onSave,
}: {
  chores: Chore[]
  busy: boolean
  onSave: (chores: Chore[]) => Promise<boolean>
}) {
  const [draft, setDraft] = useState<Chore[]>(() =>
    chores.map((c) => ({ ...c })),
  )
  const [error, setError] = useState('')
  return (
    <form
      className="mt-6 grid gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const result = choresOfDraft(draft)
        if ('error' in result) {
          setError(result.error)
          return
        }
        setError('')
        void onSave(result.chores)
      }}
    >
      <ol className="grid gap-3">
        {draft.map((row, index) => (
          <li
            key={row.id}
            aria-label={say('chores-editor.aria-label', { value: index + 1 })}
            className="flex flex-wrap items-end gap-3 rounded-2xl border p-4"
          >
            <label className="grid min-w-48 flex-1 gap-1 text-sm">
              <span className="font-medium">
                {index + 1}
                {say('chores-editor.span')}
              </span>
              <input
                className={inputClassName}
                disabled={busy}
                maxLength={LONGEST_LABEL}
                value={row.label}
                onChange={(event) =>
                  setDraft(
                    draft.map((c, i) =>
                      i === index ? { ...c, label: event.target.value } : c,
                    ),
                  )
                }
              />
            </label>
            <RowControls
              busy={busy}
              count={draft.length}
              index={index}
              removeLabel={say('chores-editor.remove-label')}
              onMove={(by) => setDraft(moved(draft, index, by))}
              onRemove={() => setDraft(draft.filter((_, i) => i !== index))}
            />
          </li>
        ))}
      </ol>
      <div className="grid gap-2">
        <Button
          className="justify-self-start"
          disabled={busy || draft.length >= MOST_CHORES}
          type="button"
          variant="outline"
          onClick={() =>
            setDraft([...draft, { id: crypto.randomUUID(), label: '' }])
          }
        >
          <Plus aria-hidden="true" />
          {say('chores-editor.button')}
        </Button>
        {draft.length >= MOST_CHORES && (
          <p className="text-xs text-muted-foreground">
            {say('chores-editor.p', { MOSTCHORES: MOST_CHORES })}
          </p>
        )}
      </div>
      <EditorFooter
        busy={busy}
        error={error}
        resetLabel={say('chores-editor.reset-label')}
        resetNote={say('chores-editor.reset-note')}
        onReset={() => setDraft(defaultChores.map((c) => ({ ...c })))}
      />
    </form>
  )
}
