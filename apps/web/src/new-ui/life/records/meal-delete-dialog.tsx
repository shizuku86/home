import { mealText } from '#/lib/food/food-items'
import type { FoodView } from '#/lib/food/food-types'
import { newButtonLook } from '../../new-button-look'
import { NewDialog } from '../../new-dialog'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/** Asks before a meal or a cooking is deleted, its photos with it. */
export function MealDeleteDialog({
  meal,
  busy,
  error,
  onDelete,
  onClose,
}: {
  meal: FoodView
  busy: boolean
  /** Why the last try failed, said in the window. */
  error: string
  onDelete: () => void
  onClose: () => void
}) {
  return (
    <NewDialog
      title={say('meals.delete-title', { content: mealText(meal) })}
      closable={!busy}
      onClose={onClose}
      footer={
        <button
          type="button"
          disabled={busy}
          className={newButtonLook(
            'primary',
            'h-9 bg-n-danger px-4 text-n-sm hover:bg-n-danger',
          )}
          onClick={onDelete}
        >
          {busy ? say('meals.deleting') : say('meals.delete-confirm')}
        </button>
      }
    >
      <p className="text-n-sm">
        {say('meals.delete-when', { day: meal.recordedOn })}
      </p>
      <p className="mt-1 text-n-sm">
        {meal.photos.length
          ? say('meals.delete-body-photos', { count: meal.photos.length })
          : say('meals.delete-body')}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-n-sm text-n-danger">
          {error}
        </p>
      )}
    </NewDialog>
  )
}
