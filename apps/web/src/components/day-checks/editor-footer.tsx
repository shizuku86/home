import { Button } from '#/components/ui/button'

/**
 * The end of a list editor: what is wrong, 保存する, and putting the
 * draft back to the first list (only the draft, until saved).
 */
export function EditorFooter({
  busy,
  error,
  resetLabel,
  resetNote,
  onReset,
}: {
  busy: boolean
  error: string
  /** As `初めの手順に戻す`. */
  resetLabel: string
  /** What the reset does, said under the buttons. */
  resetNote: string
  onReset: () => void
}) {
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button disabled={busy} type="submit">
          保存する
        </Button>
        <Button
          disabled={busy}
          type="button"
          variant="outline"
          onClick={onReset}
        >
          {resetLabel}
        </Button>
      </div>
      <p className="-mt-3 text-xs text-muted-foreground">{resetNote}</p>
    </>
  )
}
