import { useId, useState } from 'react'
import { Plus } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { EditorFooter } from '#/components/day-checks/editor-footer'
import { RowControls } from '#/components/day-checks/row-controls'
import { Button } from '#/components/ui/button'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { LONGEST_LABEL, labelOf } from '#/lib/day-checks/check-labels'
import { moved } from '#/lib/day-checks/moved'
import {
  defaultSteps,
  MOST_STEPS,
  singleKinds,
} from '#/lib/routine/routine-steps'
import type { RoutineStep, RoutineStepKind } from '#/lib/routine/routine-types'
import { videoIdOfUrl, watchUrl } from '#/lib/routine/youtube'

/** A step as it is being edited: a video's link as typed. */
interface DraftStep {
  id: string
  kind: RoutineStepKind
  label: string
  url: string
}

const kindNames: Record<RoutineStepKind, string> = {
  wake: 'おはよう',
  video: '動画',
  weight: '体重',
  check: 'チェック',
}

const kindHelp: Record<RoutineStepKind, string> = {
  wake: 'おはようを記録すると済みます。',
  video: '動画を流し、終えたらチェックを入れます。',
  weight: '体重を記録すると済みます。',
  check: 'チェックを入れると済みます。',
}

const draftOf = (steps: readonly RoutineStep[]): DraftStep[] =>
  steps.map((s) => ({
    id: s.id,
    kind: s.kind,
    label: s.label,
    url: s.videoId ? watchUrl(s.videoId) : '',
  }))

/** The steps to save, or what is wrong with the draft. */
function stepsOfDraft(
  draft: DraftStep[],
): { steps: RoutineStep[] } | { error: string } {
  if (draft.length === 0) return { error: '手順を1つ以上にしてください。' }
  const steps: RoutineStep[] = []
  for (const [index, row] of draft.entries()) {
    const label = labelOf(row.label)
    if (!label)
      return {
        error: `${index + 1}番目の手順の名前を入力してください（${LONGEST_LABEL}文字まで）。`,
      }
    if (row.kind !== 'video') {
      steps.push({ id: row.id, kind: row.kind, label })
      continue
    }
    const videoId = videoIdOfUrl(row.url)
    if (!videoId)
      return {
        error: `${index + 1}番目の動画の URL が読めません。YouTube の動画の URL を貼ってください。`,
      }
    steps.push({ id: row.id, kind: row.kind, label, videoId })
  }
  return { steps }
}

/**
 * The routine's steps: names, order, the videos, steps added and taken
 * out. Nothing is kept until 保存する.
 */
export function RoutineStepsEditor({
  steps,
  busy,
  onSave,
}: {
  steps: RoutineStep[]
  busy: boolean
  onSave: (steps: RoutineStep[]) => Promise<boolean>
}) {
  const ids = useId()
  const [draft, setDraft] = useState(() => draftOf(steps))
  const [error, setError] = useState('')
  const [newKind, setNewKind] = useState<RoutineStepKind>('check')
  const taken = (kind: RoutineStepKind) =>
    singleKinds.includes(kind) && draft.some((s) => s.kind === kind)
  const kinds = (Object.keys(kindNames) as RoutineStepKind[]).filter(
    (kind) => !taken(kind),
  )
  const kindToAdd = kinds.includes(newKind) ? newKind : 'check'

  const edit = (index: number, change: Partial<DraftStep>) =>
    setDraft(draft.map((s, i) => (i === index ? { ...s, ...change } : s)))

  return (
    <form
      className="mt-6 grid gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const result = stepsOfDraft(draft)
        if ('error' in result) {
          setError(result.error)
          return
        }
        setError('')
        void onSave(result.steps)
      }}
    >
      <ol className="grid gap-3">
        {draft.map((row, index) => (
          <li
            key={row.id}
            aria-label={`${index + 1}番目の手順`}
            className="grid gap-3 rounded-2xl border p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">
                {index + 1}. {kindNames[row.kind]}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {kindHelp[row.kind]}
                </span>
              </p>
              <RowControls
                busy={busy}
                count={draft.length}
                index={index}
                removeLabel="この手順を外す"
                onMove={(by) => setDraft(moved(draft, index, by))}
                onRemove={() => setDraft(draft.filter((_, i) => i !== index))}
              />
            </div>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">名前</span>
              <input
                className={inputClassName}
                disabled={busy}
                maxLength={LONGEST_LABEL}
                value={row.label}
                onChange={(event) => edit(index, { label: event.target.value })}
              />
            </label>
            {row.kind === 'video' && (
              <label className="grid gap-1 text-sm">
                <span className="font-medium">YouTube の URL</span>
                <input
                  className={inputClassName}
                  disabled={busy}
                  inputMode="url"
                  placeholder="https://youtu.be/…"
                  value={row.url}
                  onChange={(event) => edit(index, { url: event.target.value })}
                />
              </label>
            )}
          </li>
        ))}
      </ol>

      <section
        aria-labelledby={`${ids}-add`}
        className="grid gap-3 rounded-2xl border border-dashed p-4"
      >
        <h2 id={`${ids}-add`} className="text-sm font-semibold">
          手順を足す
        </h2>
        <SegmentedControl
          disabled={busy}
          label="種類"
          options={kinds.map((kind) => ({
            value: kind,
            label: kindNames[kind],
          }))}
          value={kindToAdd}
          onChange={setNewKind}
        />
        <p className="text-xs text-muted-foreground">{kindHelp[kindToAdd]}</p>
        <Button
          className="justify-self-start"
          disabled={busy || draft.length >= MOST_STEPS}
          type="button"
          variant="outline"
          onClick={() =>
            setDraft([
              ...draft,
              {
                id: crypto.randomUUID(),
                kind: kindToAdd,
                label: '',
                url: '',
              },
            ])
          }
        >
          <Plus aria-hidden="true" />
          足す
        </Button>
        {draft.length >= MOST_STEPS && (
          <p className="text-xs text-muted-foreground">
            手順は {MOST_STEPS} までです。
          </p>
        )}
      </section>

      <EditorFooter
        busy={busy}
        error={error}
        resetLabel="初めの手順に戻す"
        resetNote="「初めの手順に戻す」は下書きだけを戻します。保存するまで記録の手順は変わりません。"
        onReset={() => setDraft(draftOf(defaultSteps))}
      />
    </form>
  )
}
