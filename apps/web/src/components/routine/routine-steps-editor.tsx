import { useId, useState } from 'react'
import { Plus } from 'lucide-react'

import { inputClassName } from '#/components/auth-card'
import { EditorFooter } from '#/components/day-checks/editor-footer'
import { RowControls } from '#/components/day-checks/row-controls'
import { Button } from '#/components/ui/button'
import { SegmentedControl } from '#/components/ui/segmented-control'
import { LONGEST_LABEL, labelOf } from '#/lib/day-checks/check-labels'
import { moved } from '#/lib/day-checks/moved'
import { morningPreset } from '#/lib/routine/morning-preset'
import { MOST_STEPS, singleKinds } from '#/lib/routine/routine-steps'
import type { RoutineStep, RoutineStepKind } from '#/lib/routine/routine-types'
import { videoIdOfUrl, watchUrl } from '#/lib/routine/youtube'

import { textOf } from '#/lib/text/text'
import routineText from '#/text/routine.gen'

const say = textOf(routineText)
/** A step as it is being edited: a video's link as typed. */
interface DraftStep {
  id: string
  kind: RoutineStepKind
  label: string
  url: string
}

const kindNames: Record<RoutineStepKind, string> = {
  get wake() {
    return say('routine-steps-editor.wake')
  },
  get video() {
    return say('routine-steps-editor.video')
  },
  get weight() {
    return say('routine-step-card.link-2')
  },
  get check() {
    return say('routine-steps-editor.check')
  },
}

const kindHelp: Record<RoutineStepKind, string> = {
  get wake() {
    return say('routine-steps-editor.wake-2')
  },
  get video() {
    return say('routine-steps-editor.video-2')
  },
  get weight() {
    return say('routine-steps-editor.weight')
  },
  get check() {
    return say('routine-steps-editor.check-2')
  },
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
  if (draft.length === 0) return { error: say('routine-steps-editor.error') }
  const steps: RoutineStep[] = []
  for (const [index, row] of draft.entries()) {
    const label = labelOf(row.label)
    if (!label)
      return {
        error: say('routine-steps-editor.error-2', {
          value: index + 1,
          LONGESTLABEL: LONGEST_LABEL,
        }),
      }
    if (row.kind !== 'video') {
      steps.push({ id: row.id, kind: row.kind, label })
      continue
    }
    const videoId = videoIdOfUrl(row.url)
    if (!videoId)
      return {
        error: say('routine-steps-editor.error-3', { value: index + 1 }),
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
            aria-label={say('routine-steps-editor.aria-label', {
              value: index + 1,
            })}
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
                removeLabel={say('routine-steps-editor.remove-label')}
                onMove={(by) => setDraft(moved(draft, index, by))}
                onRemove={() => setDraft(draft.filter((_, i) => i !== index))}
              />
            </div>
            <label className="grid gap-1 text-sm">
              <span className="font-medium">
                {say('routine-steps-editor.span')}
              </span>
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
                <span className="font-medium">
                  {say('routine-steps-editor.span-2')}
                </span>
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
          {say('routine-steps-editor.h2')}
        </h2>
        <SegmentedControl
          disabled={busy}
          label={say('routine-steps-editor.label')}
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
          {say('routine-steps-editor.button')}
        </Button>
        {draft.length >= MOST_STEPS && (
          <p className="text-xs text-muted-foreground">
            {say('routine-steps-editor.p', { MOSTSTEPS: MOST_STEPS })}
          </p>
        )}
      </section>

      <EditorFooter
        busy={busy}
        error={error}
        resetLabel={say('routine-steps-editor.reset-label')}
        resetNote={say('routine-steps-editor.reset-note')}
        onReset={() => setDraft(draftOf(morningPreset()))}
      />
    </form>
  )
}
