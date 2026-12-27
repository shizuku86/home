import { Button } from '#/components/ui/button'
import { yen } from './food-record'
import type { FoodRecord } from './food-record'
import { foodPhotoUrl } from '#/lib/food'
import { mealText } from '#/lib/food/food-items'
import { PhotoStrip } from '../photos/photo-strip'

import { textOf } from '#/lib/text/text'
import mealsText from '#/text/meals.gen'

const say = textOf(mealsText)
/** One meal or cooking record in the list. */
export function FoodRecordCard({
  record,
  cooking,
  busy,
  onEdit,
}: {
  record: FoodRecord
  cooking: boolean
  busy: boolean
  onEdit: () => void
}) {
  return (
    <article className="min-w-0 rounded-2xl border p-5">
      {!!record.photos?.length && (
        <PhotoStrip
          photos={record.photos}
          label={mealText(record)}
          open={foodPhotoUrl}
        />
      )}
      <p className="text-sm text-muted-foreground">{record.recordedOn}</p>
      <h3 className="mt-2 whitespace-pre-wrap break-words text-lg font-semibold">
        {mealText(record)}
      </h3>
      <p className="mt-3">
        {say('food-record-card.p', {
          value: cooking
            ? say('food-record-card.p-2')
            : say('food-record-card.p-3'),
          yen: yen(record.amount),
        })}
      </p>
      {cooking && (
        <>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm">
            {say('food-record-card.p-4')}
            {record.recipe}
          </p>
          <p className="mt-3">
            {say('food-record-card.p-5')}
            {record.timesEaten}
            {say('food-record-card.p-6')}
          </p>
          <p>
            {say('food-record-card.p-7', {
              value:
                record.costPerMeal == null
                  ? say('food-record-card.p-8')
                  : yen(record.costPerMeal),
            })}
          </p>
        </>
      )}
      <Button
        variant="outline"
        className="mt-4"
        disabled={busy}
        onClick={onEdit}
        aria-label={say('food-record-card.aria-label', {
          content: mealText(record),
        })}
      >
        {say('food-record-card.button')}
      </Button>
    </article>
  )
}
