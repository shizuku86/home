import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Trash2, Utensils } from 'lucide-react'

import { errorText } from '#/lib/error-text'
import { foodRoute } from '#/lib/food'
import { mealText } from '#/lib/food/food-items'
import { foodChanged, onFoodChanged } from '#/lib/food/food-changed'
import type { FoodView } from '#/lib/food/food-types'
import { inDayOrder, mealKindName } from '#/lib/food/meal-kinds'
import type { MealKind } from '#/lib/food/meal-kinds'
import type { SealedFood } from '#/lib/sealed-food'
import { cn } from '#/lib/utils'
import { GumTimes } from '../gum/gum-times'
import { newButtonLook } from '../new-button-look'
import { NewDialog } from '../new-dialog'
import { newFieldLook } from '../new-field-look'
import { Row } from './life-row'
import { MealDeleteDialog } from './records/meal-delete-dialog'
import { MealFoodDialogs } from './records/meal-food-dialog'
import { MealFoodsField } from './records/meal-foods-field'
import { MealKindChoice } from './records/meal-kind-choice'
import { movedText } from './records/moved-text'
import { useFoodItems } from './records/use-food-items'
import { useMealFoods } from './records/use-meal-foods'

import { textOf } from '#/lib/text/text'
import newLifeText from '#/text/new-life.gen'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeText)
const sayRecords = textOf(newLifeRecordsText)

/** How many records one read takes: read on until the day is passed. */
const MEALS_PAGE = 50

/**
 * The meals of `day`: the records come newest day first, so pages are
 * read until one ends before the day (or the records do). With them, all
 * that was read, the later days too: a gum of the day may have ended with
 * one of the next.
 */
async function mealsOn(food: SealedFood, day: string) {
  const found: FoodView[] = []
  const around: FoodView[] = []
  for (let offset = 0; ; offset += MEALS_PAGE) {
    const page = await food.list('meals', { limit: MEALS_PAGE, offset })
    around.push(...page)
    found.push(...page.filter((meal) => meal.recordedOn === day))
    const last = page.at(-1)
    if (page.length < MEALS_PAGE || !last || last.recordedOn < day)
      return { meals: inDayOrder(found.reverse()), around }
  }
}

const yen = (amount: number) => amount.toLocaleString('ja-JP')

/**
 * 食事: the day's meals of the meal records (the current page's), and
 * 食事を記録 to add one (what was eaten and what it cost) in a window.
 * Photos, cooking and other days are on 食事 (`/life/meals`).
 */
export function MealsRow({ day }: { day: string }) {
  const status = foodRoute.useStatus()
  // The records open now: another account's are another engine, read
  // anew; what was read for the one before is dropped, never shown.
  const engine = status === 'open' ? foodRoute.current() : undefined
  const [shown, setShown] = useState<{
    engine: SealedFood
    day: string
    meals: FoodView[]
    around: FoodView[]
  }>()
  const current =
    shown && shown.engine === engine && shown.day === day ? shown : undefined
  const meals = current?.meals
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [adding, setAdding] = useState(false)
  /** The meal asked about before it is deleted. */
  const [deleting, setDeleting] = useState<FoodView>()
  // Only the latest read is shown: one started for another account or
  // another day, finishing later, is dropped.
  const latest = useRef(0)
  const read = useCallback(async () => {
    const request = ++latest.current
    if (!engine) return
    try {
      // What ChatGPT put in first; not read (offline, say), the rest is.
      const moved = await engine.moveInbox().catch(() => undefined)
      const found = await mealsOn(engine, day)
      if (request !== latest.current) return
      const said = moved && movedText(moved)
      if (said) setNotice(said)
      setShown({ engine, day, ...found })
      setError('')
    } catch (cause) {
      if (request === latest.current) setError(errorText(cause))
    }
  }, [engine, day])
  useEffect(() => {
    setError('')
    setNotice('')
    setAdding(false)
    setDeleting(undefined)
    void read()
  }, [read])
  // ガム on the same page shows and changes the same records.
  const readAgain = useCallback(() => void read(), [read])
  useEffect(() => onFoodChanged(readAgain), [readAgain])
  return (
    <Row
      label={say('meals')}
      doneAt={undefined}
      state={meals?.length ? say('meals-count', { count: meals.length }) : ''}
      mark={<Utensils aria-hidden="true" className="size-5" />}
    >
      {engine ? (
        <>
          {meals && meals.length > 0 && (
            <ul aria-label={say('meals-list')} className="grid gap-1">
              {meals.map((meal) => (
                <li
                  key={meal.id}
                  className="flex items-baseline justify-between gap-3 px-2 py-1 text-n-sm"
                >
                  {meal.mealKind && (
                    <span className="shrink-0 font-bold">
                      {mealKindName(meal.mealKind)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere] whitespace-pre-line">
                    {mealText(meal)}
                    {meal.gum && (
                      <GumTimes
                        meal={meal}
                        meals={current.around}
                        className="mt-0.5 text-n-xs"
                      />
                    )}
                  </div>
                  <span className="shrink-0 text-n-muted">
                    {say('meals-yen', { yen: yen(meal.amount) })}
                  </span>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={sayRecords('meals.delete-of', {
                      content: mealText(meal),
                    })}
                    title={sayRecords('meals.delete')}
                    className="-my-1 inline-flex size-8 shrink-0 items-center justify-center self-center rounded-full text-n-muted hover:bg-n-surface hover:text-n-danger focus-visible:outline-2 focus-visible:outline-n-accent"
                    onClick={() => {
                      setNotice('')
                      setDeleting(meal)
                    }}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={!meals}
            className={newButtonLook('secondary', 'mt-1 h-9 px-4 text-n-sm')}
            onClick={() => {
              setNotice('')
              setAdding(true)
            }}
          >
            {say('meals-add')}
          </button>
          <p
            role={error ? 'alert' : 'status'}
            className={cn(
              'mt-1 min-h-5 text-n-sm',
              error ? 'text-n-danger' : 'text-n-muted',
            )}
          >
            {error || notice}
          </p>
          <Link
            to="/life/meals"
            className="text-n-sm text-n-accent hover:underline"
          >
            {say('meals-more')}
          </Link>
          {deleting && (
            <DeleteWindow
              key={deleting.id}
              food={engine}
              meal={deleting}
              onClose={() => setDeleting(undefined)}
              onDeleted={async () => {
                setDeleting(undefined)
                setNotice(sayRecords('meals.deleted'))
                foodChanged(readAgain)
                await read()
              }}
            />
          )}
          {adding && (
            <MealDialog
              food={engine}
              day={day}
              onClose={() => setAdding(false)}
              onSaved={async () => {
                setAdding(false)
                setNotice(say('meals-saved'))
                await read()
              }}
            />
          )}
        </>
      ) : (
        <p role="status" className="text-n-sm text-n-muted">
          {status === 'opening' ? say('meals-opening') : say('meals-locked')}
        </p>
      )}
    </Row>
  )
}

/** Asks, then deletes the meal, unless it changed since it was shown. */
function DeleteWindow({
  food,
  meal,
  onClose,
  onDeleted,
}: {
  food: SealedFood
  meal: FoodView
  onClose: () => void
  onDeleted: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const remove = async () => {
    setBusy(true)
    setError('')
    try {
      await food.remove('meals', meal.id, meal.updatedAt)
    } catch (cause) {
      setError(errorText(cause, sayRecords('meals.delete-failed')))
      setBusy(false)
      return
    }
    await onDeleted()
  }
  return (
    <MealDeleteDialog
      meal={meal}
      busy={busy}
      error={error}
      onDelete={() => void remove()}
      onClose={onClose}
    />
  )
}

/** What was eaten and what it cost; saved for the day shown. */
function MealDialog({
  food,
  day,
  onClose,
  onSaved,
}: {
  food: SealedFood
  day: string
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const formId = useId()
  // Never chosen for them, and not saved without one.
  const [mealKind, setMealKind] = useState<MealKind>()
  const foods = useFoodItems().foods
  const meal = useMealFoods()
  const [content, setContent] = useState('')
  const [amount, setAmount] = useState('')
  // The price follows the foods chosen until one is typed.
  const [amountTyped, setAmountTyped] = useState(false)
  const shownAmount =
    amountTyped || !meal.hasFoods ? amount : String(meal.total)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const yenValue = shownAmount.trim() === '' ? 0 : Number(shownAmount)
  const withFoods = meal.hasFoods
  const amountOk =
    Number.isInteger(yenValue) && yenValue >= 0 && yenValue <= 100_000_000
  const valid =
    !!mealKind &&
    (content.trim() !== '' || withFoods) &&
    (!withFoods || !!meal.items) &&
    Number.isInteger(yenValue) &&
    yenValue >= 0 &&
    yenValue <= 100_000_000
  const save = async () => {
    if (!valid) return
    setBusy(true)
    setError('')
    try {
      await food.create('meals', {
        content: content.trim(),
        amount: yenValue,
        recordedOn: day,
        items: meal.items ?? [],
        mealKind,
      })
    } catch (cause) {
      setError(errorText(cause))
      setBusy(false)
      return
    }
    await onSaved()
  }
  return (
    <NewDialog
      title={say('meals-title')}
      closable={!busy}
      onClose={onClose}
      footer={
        <button
          type="submit"
          form={formId}
          disabled={busy || !valid}
          className={newButtonLook('primary', 'h-9 px-4 text-n-sm')}
        >
          {busy ? say('meals-saving') : say('meals-save')}
        </button>
      }
    >
      <form
        id={formId}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <MealKindChoice
          value={mealKind}
          onChange={setMealKind}
          required
          disabled={busy}
        />
        <MealFoodsField
          foods={foods}
          meal={meal}
          dishes={meal}
          disabled={busy}
        />
        <label className="block">
          <span className="mb-1 block text-n-xs font-bold">
            {withFoods ? say('meals-content-more') : say('meals-content')}
          </span>
          <textarea
            required={!withFoods}
            rows={withFoods ? 2 : 3}
            maxLength={5000}
            disabled={busy}
            className={cn(newFieldLook, 'w-full py-2 text-n-sm')}
            value={content}
            onChange={(event) => setContent(event.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-n-xs font-bold">
            {say('meals-amount')}
          </span>
          <input
            inputMode="numeric"
            disabled={busy}
            placeholder="0"
            className={cn(newFieldLook, 'h-10 w-40 text-n-sm')}
            value={shownAmount}
            onChange={(event) => {
              setAmountTyped(true)
              setAmount(event.target.value)
            }}
          />
        </label>
        {!amountOk && (
          <p role="alert" className="text-n-sm text-n-danger">
            {say('meals-invalid')}
          </p>
        )}
        {error && (
          <p role="alert" className="text-n-sm text-n-danger">
            {error}
          </p>
        )}
      </form>
      <MealFoodDialogs foods={foods} meal={meal} />
    </NewDialog>
  )
}
