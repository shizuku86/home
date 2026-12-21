import { inputClassName } from '#/components/auth-card'
import { Field } from '#/components/form-field'
import { SuggestedInput } from './suggested-input'

import { textOf } from '#/lib/text/text'
import bookFieldsText from '#/text/book-fields.gen'

const say = textOf(bookFieldsText)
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
      <Field
        label={
          magazine ? say('series-fields.label') : say('series-fields.label-2')
        }
      >
        <SuggestedInput
          suggestions={suggestions}
          placeholder={magazine ? undefined : say('series-fields.placeholder')}
          value={seriesName}
          onChange={(event) => onSeriesChange(event.target.value)}
        />
      </Field>
      <Field
        label={
          magazine ? say('series-fields.label-3') : say('series-fields.label-4')
        }
      >
        <input
          className={inputClassName}
          placeholder={
            magazine
              ? say('series-fields.placeholder-2')
              : say('series-fields.placeholder-3')
          }
          value={volumeNumber}
          onChange={(event) => onVolumeChange(event.target.value)}
        />
      </Field>
    </>
  )
}
