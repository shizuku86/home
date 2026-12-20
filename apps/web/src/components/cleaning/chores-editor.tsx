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

/** The chores to save, or what is wrong with the draft. */
function choresOfDraft(
  draft: Chore[],
): { chores: Chore[] } | { error: string } {
  if (draft.length === 0) return { error: '項目を1つ以上にしてください。' }
  const chores: Chore[] = []
  for (const [index, row] of draft.entries()) {
    const label = labelOf(row.label)
    if (!label)
      return {
        error: `${index + 1}番目の項目の名前を入力してください（${LONGEST_LABEL}文字まで）。`,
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
            aria-label={`${index + 1}番目の項目`}
            className="flex flex-wrap items-end gap-3 rounded-2xl border p-4"
          >
            <label className="grid min-w-48 flex-1 gap-1 text-sm">
              <span className="font-medium">{index + 1}. 名前</span>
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
              removeLabel="この項目を外す"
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
          項目を足す
        </Button>
        {draft.length >= MOST_CHORES && (
          <p className="text-xs text-muted-foreground">
            項目は {MOST_CHORES} までです。
          </p>
        )}
      </div>
      <EditorFooter
        busy={busy}
        error={error}
        resetLabel="初めの項目に戻す"
        resetNote="「初めの項目に戻す」は下書きだけを戻します。保存するまで記録の項目は変わりません。"
        onReset={() => setDraft(defaultChores.map((c) => ({ ...c })))}
      />
    </form>
  )
}
