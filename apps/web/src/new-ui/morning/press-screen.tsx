import { useEffect, useState } from 'react'
import type { LucideIcon } from 'lucide-react'

import { errorText } from '#/lib/error-text'
import { relayPress } from '#/lib/sleep/sleep-relay'
import { notePress } from '#/lib/sleep/sleep-today'
import type { Pressed } from '#/lib/sleep/sleep-types'
import { NewButton } from '../new-button'

/** Why a press was not taken; its room is kept. */
export function Failed({ text }: { text: string | undefined }) {
  return (
    <p role="alert" className="min-h-6 py-1 text-n-sm text-n-danger">
      {text}
    </p>
  )
}

/**
 * How long (ms) a new screen takes no press: its button stands where the
 * one before it did, and a double press there is not one here.
 */
const SETTLES = 500

/** A covering screen of one press: おはよう or おやすみ, recorded as now. */
export function PressScreen({
  user,
  icon: Icon,
  clock,
  heading,
  note,
  label,
  failed,
  error: outside,
  press,
  onPressed,
}: {
  user: string
  icon: LucideIcon
  /** The time now, shown large. */
  clock?: string
  heading: string
  note: string
  label: string
  /** What is said when it was not recorded. */
  failed: string
  /** Why the records could not be read. */
  error?: string
  press: () => Promise<Pressed>
  /** Recorded: the records are to be read again. */
  onPressed: () => Promise<unknown>
}) {
  const [busy, setBusy] = useState(false)
  // Recorded: a second press would record twice, so it stays off even if
  // the records cannot be read again.
  const [recorded, setRecorded] = useState(false)
  const [error, setError] = useState('')
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), SETTLES)
    return () => clearTimeout(timer)
  }, [])
  const onPress = async () => {
    if (!settled || busy || recorded) return
    setBusy(true)
    setError('')
    try {
      const pressed = await press()
      setRecorded(true)
      relayPress(user, pressed)
      notePress(user, pressed)
      await onPressed()
    } catch (cause) {
      setError(errorText(cause, failed))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex h-full flex-col sm:justify-center">
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center sm:flex-none sm:pb-10">
        <Icon aria-hidden="true" className="size-14 text-n-accent" />
        {clock && (
          <p
            data-testid="cover-clock"
            className="mt-5 text-[calc(4.5rem*var(--n-text-scale,1))] leading-none font-light text-n-accent tabular-nums"
          >
            {clock}
          </p>
        )}
        <h1
          id="routine-cover-heading"
          className="mt-5 text-n-3xl font-extrabold"
        >
          {heading}
        </h1>
        <p className="mt-2 text-n-muted">{note}</p>
      </div>
      <Failed text={error || outside} />
      <NewButton
        disabled={!settled || busy || recorded}
        className="h-14 w-full shrink-0 text-n-lg"
        onClick={() => void onPress()}
      >
        {label}
      </NewButton>
    </div>
  )
}
