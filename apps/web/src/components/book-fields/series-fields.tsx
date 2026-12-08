import { inputClassName } from '#/components/auth-card'
import { Field } from '#/components/form-field'
import { SuggestedInput } from './suggested-input'

/**
 * A book's series and its volume in it; for a magazine, its name and the
 * issue.
 */
export function SeriesFields({
  magazine = false,
  seriesName,
  volumeNumber,
  suggestions,
  onSeriesChange,
  onVolumeChange,
}: {
  magazine?: boolean
  seriesName: string
  volumeNumber: string
  /** The series already used. */
  suggestions: readonly string[]
  onSeriesChange: (seriesName: string) => void
  onVolumeChange: (volumeNumber: string) => void
}) {
  return (
    <>
      <Field label={magazine ? '誌名' : 'シリーズ（任意）'}>
        <SuggestedInput
          suggestions={suggestions}
          placeholder={magazine ? undefined : '既存から選択、または新規入力'}
          value={seriesName}
          onChange={(event) => onSeriesChange(event.target.value)}
        />
      </Field>
      <Field label={magazine ? '号' : '巻数・巻名（任意）'}>
        <input
          className={inputClassName}
          placeholder={magazine ? '2026年1月号 など' : '1、上、下 など'}
          value={volumeNumber}
          onChange={(event) => onVolumeChange(event.target.value)}
        />
      </Field>
    </>
  )
}
