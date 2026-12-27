import { useState } from 'react'

import { foodItemFieldsOf, foodItemLimits } from '#/lib/food/food-items'
import type { FoodItem } from '#/lib/food/food-items'
import { basicNutrients, nutrientKeys } from '#/lib/food/nutrients'
import type { Nutrient } from '#/lib/food/nutrients'
import type { SealedFoodItems } from '#/lib/food/sealed-food-items'
import { cn } from '#/lib/utils'
import { NewButton } from '../../new-button'
import { NewChoice } from '../../new-choice'
import { NewDialog } from '../../new-dialog'
import { newFieldLook } from '../../new-field-look'
import { NumberField, labelLook } from './number-field'
import { NutrientFields, wrongNutrient } from './nutrient-fields'

import { textOf } from '#/lib/text/text'
import newLifeRecordsText from '#/text/new-life-records.gen'

const say = textOf(newLifeRecordsText)

export type ChangeFoodItems = (
  work: (items: SealedFoodItems) => Promise<unknown>,
  messages: { done: string; failed: string },
) => Promise<boolean>

/** What is typed as a number; undefined while nothing is. */
const typed = (text: string) =>
  text.trim() === '' ? undefined : Number(text.trim())

/** Whether an amount typed (of a food, of drinks, in ml) can be kept. */
const wrongQuantity = (text: string) =>
  typed(text) !== undefined &&
  !foodItemFieldsOf({ name: 'x', unit: '', quantity: typed(text) })

/**
 * いつものを追加 / いつものを編集: a food (how much, in a unit) or a drink
 * (how many, of how many ml), its price and what nutrients are known.
 */
export function FoodItemDialog({
  food,
  busy,
  onChange,
  onClose,
}: {
  food?: FoodItem
  busy: boolean
  onChange: ChangeFoodItems
  onClose: () => void
}) {
  const [id] = useState(() => crypto.randomUUID())
  const [kind, setKind] = useState<'food' | 'drink'>(
    food?.ml === undefined ? 'food' : 'drink',
  )
  const drink = kind === 'drink'
  const [name, setName] = useState(food?.name ?? '')
  // A food's amount and a drink's are typed apart: neither is lost, nor
  // taken for the other, when the kind is changed.
  const [quantity, setQuantity] = useState(
    food && food.ml === undefined ? String(food.quantity) : '',
  )
  const [unit, setUnit] = useState(
    food && food.ml === undefined ? food.unit : 'g',
  )
  const [count, setCount] = useState(
    food?.ml === undefined ? '1' : String(food.quantity),
  )
  const [ml, setMl] = useState(food?.ml === undefined ? '' : String(food.ml))
  const [price, setPrice] = useState(
    food?.price == null ? '' : String(food.price),
  )
  const [nutrients, setNutrients] = useState<Partial<Record<Nutrient, string>>>(
    () =>
      Object.fromEntries(
        nutrientKeys.map((key) => [key, String(food?.nutrients?.[key] ?? '')]),
      ),
  )
  const [working, setWorking] = useState(false)

  /** The nutrients beside the basic ones that have a field. */
  const [chosen, setChosen] = useState(() =>
    nutrientKeys.filter(
      (key) =>
        !basicNutrients.includes(key) && food?.nutrients?.[key] !== undefined,
    ),
  )
  // One no longer chosen keeps what was typed, but is not kept.
  const asked = [...basicNutrients, ...chosen]
  const quantityWrong = wrongQuantity(drink ? count : quantity)
  const mlWrong = drink && wrongQuantity(ml)
  const priceWrong =
    typed(price) !== undefined &&
    !foodItemFieldsOf({ name: 'x', unit: '', quantity: 1, price: typed(price) })
  const problem = quantityWrong
    ? drink
      ? say('foods.bad-count')
      : say('foods.bad-quantity')
    : mlWrong
      ? say('foods.bad-ml')
      : priceWrong
        ? say('foods.bad-price')
        : asked.some((key) => wrongNutrient(nutrients[key] ?? ''))
          ? say('foods.bad-nutrient')
          : ''
  const fields =
    // Without its ml a drink would be kept as a food.
    drink && typed(ml) === undefined
      ? undefined
      : foodItemFieldsOf({
          name,
          price: typed(price),
          nutrients: Object.fromEntries(
            asked.map((key) => [key, typed(nutrients[key] ?? '')]),
          ),
          ...(drink
            ? { quantity: typed(count), unit: '', ml: typed(ml) }
            : { quantity: typed(quantity), unit }),
        })
  const save = () => {
    if (!fields || working) return
    setWorking(true)
    void onChange(
      (items) => (food ? items.update(food, fields) : items.add(id, fields)),
      { done: say('foods.saved'), failed: say('meals.save-failed') },
    ).then((done) => {
      setWorking(false)
      if (done) onClose()
    })
  }
  return (
    <NewDialog
      title={food ? say('foods.form-edit') : say('foods.form-add')}
      closable={!working}
      onClose={onClose}
      footer={
        <NewButton
          disabled={busy || working || !fields}
          className="h-9 px-4 text-n-sm"
          onClick={save}
        >
          {working ? say('meals.form.saving') : say('meals.form.save')}
        </NewButton>
      }
    >
      <fieldset disabled={working} className="grid gap-4">
        <NewChoice<'food' | 'drink'>
          legend={say('foods.kind')}
          options={[
            { value: 'food', label: say('foods.kind-food') },
            { value: 'drink', label: say('foods.kind-drink') },
          ]}
          value={kind}
          disabled={working}
          onChange={setKind}
        />
        <label className={labelLook}>
          {say('foods.name')}
          <input
            className={newFieldLook}
            maxLength={foodItemLimits.name}
            placeholder={
              drink
                ? say('foods.name-placeholder-drink')
                : say('foods.name-placeholder')
            }
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-3">
          {drink ? (
            <>
              <NumberField
                key="count"
                label={say('foods.count')}
                wrong={quantityWrong}
                className="w-24"
                value={count}
                onChange={setCount}
              />
              <NumberField
                key="ml"
                label={say('foods.ml')}
                wrong={mlWrong}
                className="w-28"
                value={ml}
                onChange={setMl}
              />
            </>
          ) : (
            <>
              <NumberField
                key="quantity"
                label={say('foods.quantity')}
                wrong={quantityWrong}
                className="w-28"
                value={quantity}
                onChange={setQuantity}
              />
              <label className={labelLook}>
                {say('foods.unit')}
                <input
                  className={cn(newFieldLook, 'w-24')}
                  maxLength={foodItemLimits.unit}
                  value={unit}
                  onChange={(event) => setUnit(event.target.value)}
                />
              </label>
            </>
          )}
          <NumberField
            label={say('foods.price')}
            wrong={priceWrong}
            whole
            className="w-32"
            value={price}
            onChange={setPrice}
          />
        </div>
        <p className="-mt-2 text-n-xs text-n-muted">
          {drink ? say('foods.note-drink') : say('foods.note')}
        </p>
        <NutrientFields
          values={nutrients}
          onChange={(key, value) =>
            setNutrients((now) => ({ ...now, [key]: value }))
          }
          chosen={chosen}
          onChoose={(key, on) =>
            setChosen((now) =>
              on ? [...now, key] : now.filter((other) => other !== key),
            )
          }
        />
        {problem && (
          <p role="alert" className="text-n-sm text-n-danger">
            {problem}
          </p>
        )}
      </fieldset>
    </NewDialog>
  )
}
