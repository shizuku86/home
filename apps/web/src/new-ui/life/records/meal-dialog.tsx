import { useId, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'

import type {
  FoodKind,
  FoodRecord,
  FoodRecordInput,
} from '#/components/meals/food-record'
import type { PhotoChanges } from '#/components/photos/photo-changes'
import { PhotoImage } from '#/components/photos/photo-image'
import { usePhotoChanges } from '#/components/photos/use-photo-changes'
import { foodPhotoUrl } from '#/lib/food'
import { dateValue } from '#/lib/sleep/moment-input'
import { photosPerRecord } from '#/lib/photos/photo-rules'
import { cn } from '#/lib/utils'
import { MealKindChoice } from './meal-kind-choice'
import { MealFoodDialogs } from './meal-food-dialog'
import { MealFoodsField } from './meal-foods-field'
import { useFoodItems } from './use-food-items'
import { useMealFoods } from './use-meal-foods'
import { newButtonLook } from '../../new-button-look'
import { NewDialog } from '../../new-dialog'
import { newFieldLook } from '../../new-field-look'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

/** A whole number from `min` to `max`, or undefined. */
const wholeIn = (value: string, min: number, max: number) => {
  if (!/^\d+$/.test(value.trim())) return undefined
  const number = Number(value)
  return number >= min && number <= max ? number : undefined
}

/**
 * 食事を記録 / 自炊を記録 / 記録を編集, in a window: what was eaten, the
 * day and the price (for cooking, the cost of the ingredients, how many
 * meals it made and the recipe), and up to six photos. Nothing is saved
 * until 保存する; while saving it cannot be closed.
 */
export function MealDialog({
  kind,
  record,
  busy,
  error,
  onClose,
  onSave,
}: {
  kind: FoodKind
  record?: FoodRecord
  busy: boolean
  /** The last save's failure, said in the window. */
  error: string
  onClose: () => void
  onSave: (input: FoodRecordInput, photos: PhotoChanges) => void
}) {
  const cooking = kind === 'cooking'
  const formId = useId()
  const photos = usePhotoChanges(record?.photos ?? [])
  const [content, setContent] = useState(record?.content ?? '')
  const [day, setDay] = useState(record?.recordedOn ?? dateValue(new Date()))
  // Never chosen for them. One recorded before there were any may stay
  // without.
  const [mealKind, setMealKind] = useState(record?.mealKind)
  const kindRequired = !cooking && !record
  const foods = useFoodItems().foods
  const meal = useMealFoods(record?.items)
  const [amount, setAmount] = useState(record ? String(record.amount) : '')
  // The price follows the foods chosen until one is typed (or, rewriting
  // a record, unless its price was not theirs).
  const [amountTyped, setAmountTyped] = useState(
    () =>
      !!record &&
      record.amount !==
        (record.items ?? []).reduce((sum, item) => sum + (item.price ?? 0), 0),
  )
  const shownAmount =
    amountTyped || cooking || !meal.hasFoods ? amount : String(meal.total)
  const withFoods = !cooking && meal.hasFoods
  const [times, setTimes] = useState(String(record?.timesEaten ?? 0))
  const [recipe, setRecipe] = useState(record?.recipe ?? '')
  const [problem, setProblem] = useState('')
  const field = cn(newFieldLook, 'text-n-sm')
  return (
    <NewDialog
      title={
        record
          ? say('meals.form.edit')
          : cooking
            ? say('meals.form.add-cooking')
            : say('meals.form.add-meals')
      }
      closable={!busy}
      onClose={onClose}
      footer={
        <button
          type="submit"
          form={formId}
          disabled={busy || photos.preparing}
          className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
        >
          {busy ? say('meals.form.saving') : say('meals.form.save')}
        </button>
      }
    >
      <form
        id={formId}
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          const price = wholeIn(shownAmount, 0, 100_000_000)
          const eaten = wholeIn(times, 0, 100_000)
          const said =
            kindRequired && !mealKind
              ? say('meals.no-which')
              : withFoods && !meal.items
                ? say('meals.foods-bad-quantity')
                : !content.trim() && !withFoods
                  ? say('meals.form.no-content')
                  : !day
                    ? say('meals.form.no-day')
                    : price === undefined
                      ? say('meals.form.bad-amount')
                      : cooking && eaten === undefined
                        ? say('meals.form.bad-times')
                        : cooking && !recipe.trim()
                          ? say('meals.form.no-recipe')
                          : ''
          setProblem(said)
          if (said || price === undefined) return
          onSave(
            {
              content: content.trim(),
              amount: price,
              recordedOn: day,
              ...(cooking
                ? { recipe: recipe.trim(), timesEaten: eaten }
                : {
                    items: meal.items ?? [],
                    ...(mealKind ? { mealKind } : {}),
                  }),
            },
            photos.changes(),
          )
        }}
      >
        <fieldset disabled={busy} className="grid gap-4">
          {!cooking && (
            <MealKindChoice
              value={mealKind}
              onChange={setMealKind}
              required={kindRequired}
            />
          )}
          {!cooking && (
            <MealFoodsField foods={foods} meal={meal} dishes={meal} />
          )}
          <label className="grid gap-1">
            <span className="text-n-xs font-bold text-n-muted">
              {withFoods
                ? say('meals.form.content-more')
                : say('meals.form.content')}
            </span>
            <textarea
              value={content}
              maxLength={5000}
              rows={2}
              className={cn(field, 'min-h-16 py-2')}
              onChange={(event) => setContent(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <label className="grid gap-1">
              <span className="text-n-xs font-bold text-n-muted">
                {say('meals.form.day')}
              </span>
              <input
                type="date"
                value={day}
                className={cn(field, 'h-10 w-40')}
                onChange={(event) => setDay(event.target.value)}
              />
            </label>
            <label className="grid gap-1">
              <span className="text-n-xs font-bold text-n-muted">
                {cooking ? say('meals.form.cost') : say('meals.form.amount')}
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={shownAmount}
                className={cn(field, 'h-10 w-32')}
                onChange={(event) => {
                  setAmountTyped(true)
                  setAmount(event.target.value)
                }}
              />
            </label>
            {cooking && (
              <label className="grid gap-1">
                <span className="text-n-xs font-bold text-n-muted">
                  {say('meals.form.times')}
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={times}
                  className={cn(field, 'h-10 w-24')}
                  onChange={(event) => setTimes(event.target.value)}
                />
              </label>
            )}
          </div>
          {cooking && (
            <>
              <label className="grid gap-1">
                <span className="text-n-xs font-bold text-n-muted">
                  {say('meals.form.recipe')}
                </span>
                <textarea
                  value={recipe}
                  maxLength={20000}
                  rows={5}
                  className={cn(field, 'min-h-32 py-2')}
                  onChange={(event) => setRecipe(event.target.value)}
                />
              </label>
              <p className="-mt-2 text-n-xs text-n-muted">
                {say('meals.form.per-meal')}
              </p>
            </>
          )}
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-n-xs font-bold text-n-muted">
              {say('meals.form.photos', { count: photosPerRecord })}
            </legend>
            {(photos.kept.length > 0 || photos.added.length > 0) && (
              <ul className="flex flex-wrap gap-2">
                {photos.kept.map((photo, index) => (
                  <li key={photo.id} className="relative">
                    <PhotoImage
                      url={photo.url}
                      open={foodPhotoUrl}
                      alt={say('meals.form.photo-kept', { index: index + 1 })}
                      blank="bg-n-surface"
                      className="size-20 rounded-lg border border-n-line object-cover"
                    />
                    <RemovePhoto
                      label={say('meals.form.photo-remove')}
                      onClick={() => photos.remove(photo.id)}
                    />
                  </li>
                ))}
                {photos.added.map((item, index) => (
                  <li key={item.preview} className="relative">
                    <img
                      src={item.preview}
                      alt={say('meals.form.photo-added', { index: index + 1 })}
                      className="size-20 rounded-lg border border-n-line object-cover"
                    />
                    <RemovePhoto
                      label={say('meals.form.photo-unadd')}
                      onClick={() => photos.unadd(item)}
                    />
                  </li>
                ))}
              </ul>
            )}
            <label
              className={newButtonLook(
                'secondary',
                'h-9 w-fit cursor-pointer gap-1.5 px-3 text-n-sm has-[:disabled]:cursor-default has-[:disabled]:opacity-50 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-n-accent',
              )}
            >
              <ImagePlus aria-hidden="true" className="size-4" />
              {photos.preparing
                ? say('meals.form.photo-preparing')
                : say('meals.form.photo-add')}
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                disabled={photos.room <= 0 || photos.preparing}
                onChange={(event) => {
                  void photos.addFiles(event.target.files)
                  event.target.value = ''
                }}
              />
            </label>
            <p className="text-n-xs text-n-muted">
              {say('meals.form.photo-note')}
            </p>
            {photos.error && (
              <p role="alert" className="text-n-sm text-n-danger">
                {photos.error}
              </p>
            )}
          </fieldset>
        </fieldset>
        {(problem || error) && (
          <p role="alert" className="text-n-sm text-n-danger">
            {problem || error}
          </p>
        )}
      </form>
      <MealFoodDialogs foods={foods} meal={meal} />
    </NewDialog>
  )
}

/** The × in a photo's corner: takes it out of the record. */
function RemovePhoto({
  label,
  onClick,
}: {
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="absolute -top-1.5 -right-1.5 inline-flex size-6 items-center justify-center rounded-full bg-n-ink text-n-bg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-n-accent"
      onClick={onClick}
    >
      <X aria-hidden="true" className="size-3.5" />
    </button>
  )
}
