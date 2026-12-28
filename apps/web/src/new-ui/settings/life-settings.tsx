import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'

import { useCleaning } from '#/components/cleaning/use-cleaning'
import { useNightSettings } from '#/components/night-settings/use-night-settings'
import { useRoutine } from '#/components/routine/use-routine'
import { useSleepSettings } from '#/components/sleep-settings/use-sleep-settings'
import type { Notice } from '#/components/status-message'
import { useActingAccount } from '#/lib/acting-account'
import { authClient } from '#/lib/auth-client'
import { defaultChores, MOST_CHORES } from '#/lib/cleaning/cleaning-chores'
import type { Chore } from '#/lib/cleaning/cleaning-types'
import { LONGEST_LABEL, labelOf } from '#/lib/day-checks/check-labels'
import { moved } from '#/lib/day-checks/moved'
import { useKeyring } from '#/lib/keys/keyring-context'
import { draftOf, settingsOfDraft } from '#/lib/night-settings/night-draft'
import type { NightDraft } from '#/lib/night-settings/night-draft'
import {
  dayNames,
  nightLimits,
  withDay,
} from '#/lib/night-settings/night-settings'
import type { NightSettings } from '#/lib/night-settings/night-settings'
import {
  defaultSteps,
  MOST_SECONDS,
  MOST_STEPS,
  secondsOf,
  singleKinds,
} from '#/lib/routine/routine-steps'
import { morningPreset } from '#/lib/routine/morning-preset'
import { nextMorning } from '#/lib/routine/morning-screens'
import type { RoutineStep, RoutineStepKind } from '#/lib/routine/routine-types'
import { videoIdOfUrl, watchUrl } from '#/lib/routine/youtube'
import { useSealedLibrary } from '#/lib/sealed-library/sealed-library-context'
import { sleepRoute } from '#/lib/sleep/sleep-route'
import { cn } from '#/lib/utils'
import { NewSpaceGate } from '../keys/new-space-gate'
import { newButtonLook } from '../new-button-look'
import { NewChoice } from '../new-choice'
import { newFieldLook } from '../new-field-look'
import { SettingsSection } from './settings-section'

import { textOf } from '#/lib/text/text'
import cleaningText from '#/text/cleaning.gen'
import dayChecksText from '#/text/day-checks.gen'
import morningText from '#/text/morning.gen'
import newSettingsText from '#/text/new-settings.gen'
import nightSettingsText from '#/text/night-settings.gen'
import routineText from '#/text/routine.gen'
import sleepSettingsText from '#/text/sleep-settings.gen'

const say = textOf(newSettingsText)
const sayMorning = textOf(morningText)
const sayRoutine = textOf(routineText)
const sayCleaning = textOf(cleaningText)
const sayChecks = textOf(dayChecksText)
const saySleep = textOf(sleepSettingsText)
const sayNight = textOf(nightSettingsText)

/**
 * 生活: the morning's steps, the chores, the sleep settings and the PCs'
 * night restriction, all kept with the encrypted health records, so they
 * open first.
 */
export function LifeSettings() {
  return (
    <NewSpaceGate
      route={sleepRoute}
      name={say('life')}
      opening={say('life.opening')}
    >
      <RoutineSection />
      <ChoresSection />
      <SleepSection />
      <NightSection />
    </NewSpaceGate>
  )
}

/** What a save or a check said, under a form. */
function Said({ notice, testId }: { notice?: Notice; testId?: string }) {
  return (
    <p
      role={notice?.error ? 'alert' : 'status'}
      data-testid={testId}
      className={cn(
        'mt-2 min-h-5 text-n-sm',
        notice?.error ? 'text-n-danger' : 'text-n-muted',
      )}
    >
      {notice?.text}
    </p>
  )
}

const iconButton =
  'grid size-9 place-items-center rounded-full border border-n-line text-n-ink hover:bg-n-surface focus-visible:outline-2 focus-visible:outline-n-accent disabled:opacity-40'

/** Moves a row up or down, or takes it out. */
function RowControls({
  index,
  count,
  busy,
  removeLabel,
  onMove,
  onRemove,
}: {
  index: number
  count: number
  busy: boolean
  removeLabel: string
  onMove: (by: -1 | 1) => void
  onRemove: () => void
}) {
  return (
    <div className="flex shrink-0 gap-1">
      <button
        type="button"
        aria-label={sayChecks('row-controls.aria-label')}
        disabled={busy || index === 0}
        className={iconButton}
        onClick={() => onMove(-1)}
      >
        <ArrowUp aria-hidden="true" className="size-4" />
      </button>
      <button
        type="button"
        aria-label={sayChecks('row-controls.aria-label-2')}
        disabled={busy || index === count - 1}
        className={iconButton}
        onClick={() => onMove(1)}
      >
        <ArrowDown aria-hidden="true" className="size-4" />
      </button>
      <button
        type="button"
        aria-label={removeLabel}
        disabled={busy}
        className={iconButton}
        onClick={onRemove}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  )
}

/** 保存する and putting the draft back, the end of each list. */
function ListFooter({
  busy,
  error,
  resetLabel,
  resetNote,
  onReset,
}: {
  busy: boolean
  error: string
  resetLabel: string
  resetNote: string
  onReset: () => void
}) {
  return (
    <>
      <p role="alert" className="mt-2 min-h-5 text-n-sm text-n-danger">
        {error}
      </p>
      <div className="mt-1 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
        >
          {say('life.save')}
        </button>
        <button
          type="button"
          disabled={busy}
          className={newButtonLook('secondary', 'h-9 px-4 text-n-sm')}
          onClick={onReset}
        >
          {resetLabel}
        </button>
      </div>
      <p className="mt-2 text-n-xs text-n-muted">{resetNote}</p>
    </>
  )
}

// ── 朝の手順 ──────────────────────────────────────────────

interface DraftStep {
  id: string
  kind: RoutineStepKind
  label: string
  url: string
  together: boolean
  /** As typed. */
  seconds: string
}

const kindNames: Record<RoutineStepKind, () => string> = {
  wake: () => sayRoutine('routine-steps-editor.wake'),
  video: () => sayRoutine('routine-steps-editor.video'),
  weight: () => sayRoutine('routine-step-card.link-2'),
  check: () => sayRoutine('routine-steps-editor.check'),
}

const kindHelp: Record<RoutineStepKind, () => string> = {
  wake: () => sayRoutine('routine-steps-editor.wake-2'),
  video: () => sayRoutine('routine-steps-editor.video-2'),
  weight: () => sayRoutine('routine-steps-editor.weight'),
  check: () => sayRoutine('routine-steps-editor.check-2'),
}

const stepDraftOf = (steps: readonly RoutineStep[]): DraftStep[] =>
  steps.map((s) => ({
    id: s.id,
    kind: s.kind,
    label: s.label,
    url: s.videoId ? watchUrl(s.videoId) : '',
    together: !!s.together,
    seconds: String(s.seconds ?? 0),
  }))

/** Whether the row can go on the screen of a row above it. */
const canJoin = (draft: DraftStep[], index: number) =>
  draft[index].kind !== 'wake' &&
  draft.slice(0, index).some((row) => row.kind !== 'wake')

function stepsOfDraft(
  draft: DraftStep[],
): { steps: RoutineStep[] } | { error: string } {
  if (draft.length === 0)
    return { error: sayRoutine('routine-steps-editor.error') }
  const steps: RoutineStep[] = []
  for (const [index, row] of draft.entries()) {
    const label = labelOf(row.label)
    if (!label)
      return {
        error: sayRoutine('routine-steps-editor.error-2', {
          value: index + 1,
          LONGESTLABEL: LONGEST_LABEL,
        }),
      }
    const together = row.together && canJoin(draft, index)
    const seconds =
      together || row.kind === 'wake'
        ? 0
        : secondsOf(row.seconds.trim() ? Number(row.seconds) : NaN)
    if (seconds === undefined)
      return {
        error: sayMorning('settings.seconds-invalid', {
          n: index + 1,
          most: MOST_SECONDS,
        }),
      }
    const screen = {
      ...(together && { together }),
      ...(seconds > 0 && { seconds }),
    }
    if (row.kind !== 'video') {
      steps.push({ id: row.id, kind: row.kind, label, ...screen })
      continue
    }
    const videoId = videoIdOfUrl(row.url)
    if (!videoId)
      return {
        error: sayRoutine('routine-steps-editor.error-3', { value: index + 1 }),
      }
    steps.push({ id: row.id, kind: row.kind, label, videoId, ...screen })
  }
  return { steps }
}

function RoutineSection() {
  const routine = useRoutine()
  const { records, busy } = routine
  // Shown at once while it is saved; a failed save puts it back.
  const [covering, setCovering] = useState<boolean>()
  return (
    <SettingsSection
      title={say('life.routine')}
      lead={say('life.routine-lead')}
    >
      {records && (
        <Check
          title={sayMorning('settings.cover')}
          description={sayMorning('settings.cover-note')}
          checked={covering ?? !!records.coverFrom}
          disabled={busy}
          onChange={(cover) => {
            setCovering(cover)
            void routine
              .change(
                (engine) =>
                  engine.routine.savePlan({
                    coverFrom: cover
                      ? nextMorning(new Date(), records.dayStartHour)
                      : null,
                  }),
                {
                  done: cover
                    ? sayMorning('settings.covered')
                    : sayMorning('settings.uncovered'),
                  failed: say('life.failed'),
                },
              )
              .then((saved) => {
                setCovering(undefined)
                if (saved) routine.tellOthers()
              })
          }}
        />
      )}
      {records ? (
        <StepsEditor
          // A save reads the steps again: the draft starts from them.
          key={JSON.stringify(records.steps)}
          busy={busy}
          steps={records.steps}
          covers={!!records.coverFrom}
          onSave={(steps) =>
            routine.change((engine) => engine.routine.saveSteps(steps), {
              done: say('life.routine-saved'),
              failed: say('life.failed'),
            })
          }
        />
      ) : (
        <p role="status" className="mt-3 text-n-sm text-n-muted">
          {say('life.opening')}
        </p>
      )}
      <Said
        notice={
          routine.error
            ? { error: true, text: routine.error }
            : routine.notice
              ? { text: routine.notice }
              : undefined
        }
      />
    </SettingsSection>
  )
}

function StepsEditor({
  steps,
  covers,
  busy,
  onSave,
}: {
  steps: RoutineStep[]
  /** The mornings are covered: a step's screen is set here too. */
  covers: boolean
  busy: boolean
  onSave: (steps: RoutineStep[]) => Promise<boolean>
}) {
  const [draft, setDraft] = useState(() => stepDraftOf(steps))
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
      className="mt-3"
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
      <ol className="grid gap-2">
        {draft.map((row, index) => (
          <li
            key={row.id}
            aria-label={sayRoutine('routine-steps-editor.aria-label', {
              value: index + 1,
            })}
            className="grid gap-2 rounded-md border border-n-line p-3"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 text-n-sm font-bold">
                {index + 1}. {kindNames[row.kind]()}
                <span className="block text-n-xs font-normal text-n-muted">
                  {kindHelp[row.kind]()}
                </span>
              </p>
              <RowControls
                busy={busy}
                count={draft.length}
                index={index}
                removeLabel={sayRoutine('routine-steps-editor.remove-label')}
                onMove={(by) => setDraft(moved(draft, index, by))}
                onRemove={() => setDraft(draft.filter((_, i) => i !== index))}
              />
            </div>
            <label className="grid gap-1 text-n-sm font-bold">
              {sayRoutine('routine-steps-editor.span')}
              <input
                className={newFieldLook}
                disabled={busy}
                maxLength={LONGEST_LABEL}
                value={row.label}
                onChange={(event) => edit(index, { label: event.target.value })}
              />
            </label>
            {row.kind === 'video' && (
              <label className="grid gap-1 text-n-sm font-bold">
                {sayRoutine('routine-steps-editor.span-2')}
                <input
                  className={newFieldLook}
                  disabled={busy}
                  inputMode="url"
                  placeholder="https://youtu.be/…"
                  value={row.url}
                  onChange={(event) => edit(index, { url: event.target.value })}
                />
              </label>
            )}
            {covers && canJoin(draft, index) && (
              <label className="flex items-center gap-2 text-n-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-n-accent"
                  checked={row.together}
                  disabled={busy}
                  onChange={(event) =>
                    edit(index, { together: event.target.checked })
                  }
                />
                {sayMorning('settings.together')}
              </label>
            )}
            {covers &&
              row.kind !== 'wake' &&
              !(row.together && canJoin(draft, index)) && (
                <label className="grid gap-1 text-n-sm font-bold">
                  {sayMorning('settings.seconds')}
                  <input
                    className={cn(newFieldLook, 'w-28')}
                    disabled={busy}
                    inputMode="numeric"
                    value={row.seconds}
                    onChange={(event) =>
                      edit(index, { seconds: event.target.value })
                    }
                  />
                </label>
              )}
          </li>
        ))}
      </ol>
      <section
        aria-label={sayRoutine('routine-steps-editor.h2')}
        className="mt-3 grid gap-2 rounded-md border border-dashed border-n-line p-3"
      >
        <p className="text-n-sm font-bold">
          {sayRoutine('routine-steps-editor.h2')}
        </p>
        <NewChoice
          legend={sayRoutine('routine-steps-editor.label')}
          disabled={busy}
          options={kinds.map((kind) => ({
            value: kind,
            label: kindNames[kind](),
          }))}
          value={kindToAdd}
          onChange={setNewKind}
        />
        <p className="text-n-xs text-n-muted">{kindHelp[kindToAdd]()}</p>
        <button
          type="button"
          disabled={busy || draft.length >= MOST_STEPS}
          className={newButtonLook(
            'secondary',
            'h-9 justify-self-start px-4 text-n-sm',
          )}
          onClick={() =>
            setDraft([
              ...draft,
              {
                id: crypto.randomUUID(),
                kind: kindToAdd,
                label: '',
                url: '',
                together: false,
                seconds: '0',
              },
            ])
          }
        >
          <Plus aria-hidden="true" className="mr-1 size-4" />
          {say('life.add-step')}
        </button>
        {draft.length >= MOST_STEPS && (
          <p className="text-n-xs text-n-muted">
            {sayRoutine('routine-steps-editor.p', { MOSTSTEPS: MOST_STEPS })}
          </p>
        )}
      </section>
      <ListFooter
        busy={busy}
        error={error}
        resetLabel={sayRoutine('routine-steps-editor.reset-label')}
        resetNote={sayRoutine('routine-steps-editor.reset-note')}
        onReset={() =>
          setDraft(stepDraftOf(covers ? morningPreset() : defaultSteps))
        }
      />
    </form>
  )
}

// ── 掃除の項目 ────────────────────────────────────────────

function choresOfDraft(
  draft: Chore[],
): { chores: Chore[] } | { error: string } {
  if (draft.length === 0) return { error: sayCleaning('chores-editor.error') }
  const chores: Chore[] = []
  for (const [index, row] of draft.entries()) {
    const label = labelOf(row.label)
    if (!label)
      return {
        error: sayCleaning('chores-editor.error-2', {
          value: index + 1,
          LONGESTLABEL: LONGEST_LABEL,
        }),
      }
    chores.push({ id: row.id, label })
  }
  return { chores }
}

function ChoresSection() {
  const cleaning = useCleaning()
  const { records, busy } = cleaning
  return (
    <SettingsSection title={say('life.chores')} lead={say('life.chores-lead')}>
      {records ? (
        <ChoresEditor
          key={JSON.stringify(records.chores)}
          busy={busy}
          chores={records.chores}
          onSave={(chores) =>
            cleaning.change((engine) => engine.saveChores(chores), {
              done: say('life.chores-saved'),
              failed: say('life.failed'),
            })
          }
        />
      ) : (
        <p role="status" className="mt-3 text-n-sm text-n-muted">
          {say('life.opening')}
        </p>
      )}
      <Said
        notice={
          cleaning.error
            ? { error: true, text: cleaning.error }
            : cleaning.notice
              ? { text: cleaning.notice }
              : undefined
        }
      />
    </SettingsSection>
  )
}

function ChoresEditor({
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
      className="mt-3"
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
      <ol className="grid gap-2">
        {draft.map((row, index) => (
          <li
            key={row.id}
            aria-label={sayCleaning('chores-editor.aria-label', {
              value: index + 1,
            })}
            className="flex items-center gap-2"
          >
            <span aria-hidden="true" className="w-5 text-n-sm text-n-muted">
              {index + 1}
            </span>
            <input
              aria-label={say('life.chore-name', { value: index + 1 })}
              className={cn(newFieldLook, 'min-w-0 flex-1')}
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
            <RowControls
              busy={busy}
              count={draft.length}
              index={index}
              removeLabel={sayCleaning('chores-editor.remove-label')}
              onMove={(by) => setDraft(moved(draft, index, by))}
              onRemove={() => setDraft(draft.filter((_, i) => i !== index))}
            />
          </li>
        ))}
      </ol>
      <button
        type="button"
        disabled={busy || draft.length >= MOST_CHORES}
        className={newButtonLook('secondary', 'mt-3 h-9 px-4 text-n-sm')}
        onClick={() =>
          setDraft([...draft, { id: crypto.randomUUID(), label: '' }])
        }
      >
        <Plus aria-hidden="true" className="mr-1 size-4" />
        {sayCleaning('chores-editor.button')}
      </button>
      {draft.length >= MOST_CHORES && (
        <p className="mt-2 text-n-xs text-n-muted">
          {sayCleaning('chores-editor.p', { MOSTCHORES: MOST_CHORES })}
        </p>
      )}
      <ListFooter
        busy={busy}
        error={error}
        resetLabel={sayCleaning('chores-editor.reset-label')}
        resetNote={sayCleaning('chores-editor.reset-note')}
        onReset={() => setDraft(defaultChores.map((c) => ({ ...c })))}
      />
    </form>
  )
}

// ── 睡眠 ──────────────────────────────────────────────────

/** A setting kept as soon as it is checked or unchecked. */
function Check({
  title,
  description,
  checked,
  disabled,
  onChange,
}: {
  title: string
  description: string
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="mt-4 flex items-start gap-3">
      <input
        type="checkbox"
        className="mt-1 size-4 shrink-0 accent-n-accent"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        <span className="block text-n-body font-bold">{title}</span>
        <span className="block text-n-sm text-n-muted">{description}</span>
      </span>
    </label>
  )
}

function SleepSection() {
  const user = authClient.useSession().data?.user.id
  return (
    <SettingsSection title={say('life.sleep')} lead={say('life.sleep-lead')}>
      {user && <SleepFields key={user} user={user} />}
      <SleepSharing />
      <AccountSleepSharing />
    </SettingsSection>
  )
}

function SleepFields({ user }: { user: string }) {
  const { settings, busy, message, save } = useSleepSettings(user)
  if (!settings) return <Said notice={message} />
  return (
    <>
      <label className="mt-3 grid gap-1 text-n-sm font-bold">
        {saySleep('day-start-select.label')}
        <select
          className={cn(newFieldLook, 'w-40')}
          disabled={busy}
          value={settings.dayStartHour}
          onChange={(event) =>
            void save({ ...settings, dayStartHour: Number(event.target.value) })
          }
        >
          {Array.from({ length: 24 }, (_, hour) => (
            <option key={hour} value={hour}>
              {saySleep('day-start-select.option', { hour })}
            </option>
          ))}
        </select>
        <span className="text-n-xs font-normal text-n-muted">
          {saySleep('day-start-select.span')}
        </span>
      </label>
      <Check
        title={saySleep('sleep-settings-form.title')}
        description={saySleep('sleep-settings-form.description')}
        checked={settings.prompt}
        disabled={busy}
        onChange={(prompt) => void save({ ...settings, prompt })}
      />
      <Check
        title={saySleep('sleep-settings-form.title-2')}
        description={saySleep('sleep-settings-form.description-2')}
        checked={settings.bedtimeLock}
        disabled={busy}
        onChange={(bedtimeLock) => void save({ ...settings, bedtimeLock })}
      />
      <Said notice={message} testId="sleep-settings-said" />
    </>
  )
}

/** Whether accepted followers see the sleep records: two choices. */
function SleepSharing() {
  const { sleepVisibility, setSleepVisibility, canShare } = useSealedLibrary()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Notice>()
  if (!canShare) return null
  async function choose(next: 'public' | 'private') {
    if (next === sleepVisibility) return
    setBusy(true)
    setMessage(undefined)
    try {
      await setSleepVisibility(next)
      setMessage({
        text:
          next === 'private'
            ? saySleep('sleep-sharing.text')
            : saySleep('sleep-sharing.text-2'),
      })
    } catch {
      setMessage({
        error: true,
        text:
          next === 'private'
            ? saySleep('sleep-sharing.text-3')
            : saySleep('account-sleep-sharing.text-3'),
      })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-5">
      <p className="text-n-body font-bold">{say('life.sharing')}</p>
      <p className="text-n-sm text-n-muted">
        {saySleep('sleep-sharing.description')}
      </p>
      <NewChoice
        className="mt-2"
        legend={say('life.sharing')}
        legendHidden
        disabled={busy}
        options={[
          { value: 'private', label: say('life.sharing-private') },
          { value: 'public', label: say('life.sharing-public') },
        ]}
        value={sleepVisibility === 'public' ? 'public' : 'private'}
        onChange={(next) => void choose(next)}
      />
      <Said notice={message} />
    </div>
  )
}

/** Whether each added account's followers see them too. */
function AccountSleepSharing() {
  const { setAccountSleep, canShare } = useSealedLibrary()
  const keyring = useKeyring()
  const { personas } = useActingAccount()
  const added = personas?.filter((p) => !p.first) ?? []
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Notice>()
  if (!added.length || !canShare) return null
  const entries = (keyring.vault?.personas ?? {}) as Record<
    string,
    { sleepShared?: boolean } | undefined
  >
  async function change(persona: string, shared: boolean) {
    setBusy(true)
    setMessage(undefined)
    try {
      await setAccountSleep(persona, shared)
      setMessage({
        text: shared
          ? saySleep('account-sleep-sharing.text')
          : saySleep('account-sleep-sharing.text-2'),
      })
    } catch {
      setMessage({
        error: true,
        text: shared
          ? saySleep('account-sleep-sharing.text-3')
          : saySleep('account-sleep-sharing.text-4'),
      })
    } finally {
      setBusy(false)
    }
  }
  return (
    <fieldset className="mt-3">
      <legend className="text-n-sm font-bold">
        {saySleep('account-sleep-sharing.legend')}
      </legend>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {added.map((persona) => (
          <label key={persona.id} className="flex items-center gap-2 text-n-sm">
            <input
              type="checkbox"
              className="size-4 accent-n-accent"
              checked={entries[persona.id]?.sleepShared === true}
              disabled={busy || !entries[persona.id]}
              onChange={(event) =>
                void change(persona.id, event.target.checked)
              }
            />
            {persona.name}
          </label>
        ))}
      </div>
      <Said notice={message} />
    </fieldset>
  )
}

// ── PC の夜の制限 ─────────────────────────────────────────

function NightSection() {
  const { settings, busy, message, onThisPc, save } = useNightSettings()
  return (
    <SettingsSection
      title={sayNight('night-settings-form.h2')}
      lead={sayNight('night-settings-form.p')}
    >
      {settings ? (
        <NightFields
          busy={busy}
          message={message}
          onThisPc={onThisPc}
          settings={settings}
          onSave={save}
        />
      ) : (
        <Said notice={message} />
      )}
    </SettingsSection>
  )
}

function MinutesField({
  label,
  description,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string
  description: string
  value: string
  min: number
  max: number
  disabled: boolean
  onChange: (value: string) => void
}) {
  return (
    <label className="mt-4 grid gap-1 text-n-sm font-bold">
      {sayNight('minutes-field.label', { label })}
      <input
        className={cn(newFieldLook, 'w-32')}
        disabled={disabled}
        inputMode="numeric"
        max={max}
        min={min}
        type="number"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <span className="text-n-xs font-normal text-n-muted">{description}</span>
    </label>
  )
}

function NightFields({
  settings,
  busy,
  message,
  onThisPc,
  onSave,
}: {
  settings: NightSettings
  busy: boolean
  message: Notice | undefined
  onThisPc: Notice | undefined
  onSave: (settings: NightSettings) => Promise<void>
}) {
  const [draft, setDraft] = useState<NightDraft>(() => draftOf(settings))
  const [problem, setProblem] = useState<string>()
  const change = (next: Partial<NightDraft>) => {
    setDraft({ ...draft, ...next })
    setProblem(undefined)
  }
  return (
    <form
      className="mt-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        const checked = settingsOfDraft(draft)
        if ('problem' in checked) {
          setProblem(checked.problem)
          return
        }
        void onSave(checked.settings)
      }}
    >
      <fieldset>
        <legend className="text-n-sm font-bold">
          {sayNight('night-settings-form.legend')}
        </legend>
        <div className="mt-2 grid gap-2">
          {dayNames().map((name, index) => {
            const day = draft.days[index]
            const timesOff = busy || !day.on
            const set = (next: typeof day) =>
              change({ days: withDay(draft.days, index, next) })
            return (
              <div
                key={name}
                className="grid grid-cols-[4.5rem_1fr_1fr] items-end gap-2"
              >
                <label className="flex h-11 items-center gap-2 text-n-sm font-bold">
                  <input
                    type="checkbox"
                    className="size-4 accent-n-accent"
                    checked={day.on}
                    disabled={busy}
                    onChange={(event) =>
                      set({ ...day, on: event.target.checked })
                    }
                  />
                  {sayNight('night-day-row.label', { name })}
                </label>
                <label className="grid min-w-0 gap-1 text-n-xs text-n-muted">
                  {sayNight('night-day-row.label-2')}
                  <input
                    className={cn(newFieldLook, 'min-w-0')}
                    disabled={timesOff}
                    type="time"
                    value={day.bed}
                    onChange={(event) =>
                      set({ ...day, bed: event.target.value })
                    }
                  />
                </label>
                <label className="grid min-w-0 gap-1 text-n-xs text-n-muted">
                  {sayNight('night-day-row.label-3')}
                  <input
                    className={cn(newFieldLook, 'min-w-0')}
                    disabled={timesOff}
                    type="time"
                    value={day.wake}
                    onChange={(event) =>
                      set({ ...day, wake: event.target.value })
                    }
                  />
                </label>
              </div>
            )
          })}
        </div>
        <p className="mt-2 text-n-xs text-n-muted">
          {sayNight('night-settings-form.p-2')}
        </p>
      </fieldset>
      <MinutesField
        label={sayNight('night-settings-form.label-2')}
        description={sayNight('night-settings-form.description')}
        disabled={busy}
        max={nightLimits.grace.max}
        min={nightLimits.grace.min}
        value={draft.graceMinutes}
        onChange={(graceMinutes) => change({ graceMinutes })}
      />
      <MinutesField
        label={sayNight('night-settings-form.label-3')}
        description={sayNight('night-settings-form.description-2')}
        disabled={busy}
        max={nightLimits.wait.max}
        min={nightLimits.wait.min}
        value={draft.waitMinutes}
        onChange={(waitMinutes) => change({ waitMinutes })}
      />
      <MinutesField
        label={sayNight('night-settings-form.label-4')}
        description={sayNight('night-settings-form.description-3')}
        disabled={busy}
        max={nightLimits.unlock.max}
        min={nightLimits.unlock.min}
        value={draft.unlockMinutes}
        onChange={(unlockMinutes) => change({ unlockMinutes })}
      />
      <label className="mt-4 grid gap-1 text-n-sm font-bold">
        {sayNight('night-settings-form.label-5')}
        <textarea
          className={cn(newFieldLook, 'h-auto min-h-20 py-2')}
          disabled={busy}
          maxLength={nightLimits.phrase.max * 2}
          value={draft.phrase}
          onChange={(event) => change({ phrase: event.target.value })}
        />
        <span className="text-n-xs font-normal text-n-muted">
          {sayNight('night-settings-form.span', {
            min: nightLimits.phrase.min,
            max: nightLimits.phrase.max,
          })}
        </span>
      </label>
      <p className="mt-3 text-n-xs text-n-muted">
        {sayNight('night-settings-form.p-3')}
      </p>
      <button
        type="submit"
        disabled={busy}
        className={newButtonLook('primary', 'mt-3 h-9 px-4 text-n-sm')}
      >
        {busy
          ? sayNight('night-settings-form.button')
          : sayNight('night-settings-form.button-2')}
      </button>
      <Said notice={problem ? { error: true, text: problem } : message} />
      <Said notice={onThisPc} testId="night-on-this-pc" />
    </form>
  )
}
